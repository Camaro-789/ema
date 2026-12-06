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

import math

# Pérdidas ópticas estándar (dB) según normas ITU-T G.671 / TIA-598
PERDIDA_CONECTOR = 0.30
PERDIDA_EMPALME_FUSION = 0.10
PERDIDA_PASO_ODF = 0.10
PERDIDA_FIBRA_NOMINAL = 0.05  # Reserva de atenuación por tramo típico urbano (fallback si no hay tipo/longitud)


def _calcular_perdida_cable_real(fibra_id: Optional[int], db: Optional[Session]) -> float:
    """
    Calcula la atenuación óptica real de un tramo de cable según su tipo,
    su atenuación por km (dB/km) y su longitud física total (geodésica + reservas A y B).
    Si no hay datos de coordenadas o tipo, aplica con seguridad PERDIDA_FIBRA_NOMINAL (0.05 dB).
    """
    if not fibra_id or db is None:
        return PERDIDA_FIBRA_NOMINAL

    try:
        fib_obj = db.get(FtthCableFibra, fibra_id)
        if not fib_obj or not fib_obj.elemento_id:
            return PERDIDA_FIBRA_NOMINAL

        cable_elem = db.get(FtthElemento, fib_obj.elemento_id)
        if not cable_elem:
            return PERDIDA_FIBRA_NOMINAL

        # 1. Obtener atenuación por km del tipo de cable (o fallback 0.35 - 0.40 dB/km)
        tipo = db.get(FtthTipo, cable_elem.tipo_id) if cable_elem.tipo_id else None
        props_tipo = tipo.propiedades if (tipo and isinstance(tipo.propiedades, dict)) else {}
        props_elem = cable_elem.propiedades_instancia if isinstance(cable_elem.propiedades_instancia, dict) else {}

        atenuacion_km = props_tipo.get("atenuacion") or props_elem.get("atenuacion")
        try:
            atenuacion_km = float(atenuacion_km) if atenuacion_km is not None else 0.40
        except (ValueError, TypeError):
            atenuacion_km = 0.40

        # 2. Calcular longitud física del tramo
        longitud_m = 0.0
        coords = cable_elem.coords_json
        if isinstance(coords, list) and len(coords) >= 2:
            # Sumar distancias geodésicas de todos los puntos
            for i in range(len(coords) - 1):
                p1, p2 = coords[i], coords[i+1]
                lat1, lon1 = (p1[0], p1[1]) if isinstance(p1, (list, tuple)) else (p1.get("lat"), p1.get("lng") or p1.get("lon"))
                lat2, lon2 = (p2[0], p2[1]) if isinstance(p2, (list, tuple)) else (p2.get("lat"), p2.get("lng") or p2.get("lon"))
                if lat1 is not None and lon1 is not None and lat2 is not None and lon2 is not None:
                    # Fórmula Haversine
                    phi1, phi2 = math.radians(float(lat1)), math.radians(float(lat2))
                    dphi = math.radians(float(lat2) - float(lat1))
                    dlam = math.radians(float(lon2) - float(lon1))
                    a = math.sin(dphi / 2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2)**2
                    dist = 2 * 6371000 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
                    longitud_m += dist

        # 3. Sumar reservas A y B
        res_a = float(cable_elem.reserva_A_m or props_tipo.get("reserva_A_m") or 0.0)
        res_b = float(cable_elem.reserva_B_m or props_tipo.get("reserva_B_m") or 0.0)
        longitud_total_m = longitud_m + res_a + res_b

        if longitud_total_m > 1.0:
            perdida = (longitud_total_m / 1000.0) * atenuacion_km
            return round(max(0.01, perdida), 2)
        else:
            return PERDIDA_FIBRA_NOMINAL
    except Exception:
        return PERDIDA_FIBRA_NOMINAL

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

# Ratios estándar de splitters desbalanceados FBT (Tap loss / Thru loss) según ITU-T G.671
SPLITTER_DESBALANCEADO_LOSS = {
    "5/95": (14.60, 0.60),
    "10/90": (10.60, 0.80),
    "15/85": (8.80, 1.10),
    "20/80": (7.60, 1.30),
    "30/70": (5.70, 1.90),
    "40/60": (4.40, 2.60),
    "50/50": (3.70, 3.70),
}


def _dict(obj: Any) -> dict:
    if isinstance(obj, dict):
        return obj
    if hasattr(obj, "__dict__"):
        return {k: v for k, v in obj.__dict__.items() if not k.startswith("_")}
    return {}


# Margen máximo (dB) que una medición de campo puede quedar POR ENCIMA del valor
# teórico calculado (error del power meter / conectores). Un elemento pasivo nunca
# entrega más potencia de la que recibe.
TOLERANCIA_MEDICION_DB = 1.0


def perdida_splitter(division: Optional[str], puerto_no: Optional[int] = None) -> float:
    if not division:
        return 10.70
    div = str(division).lower().replace(" ", "").replace(":", "x")
    if div in SPLITTER_LOSS:
        return SPLITTER_LOSS[div]
    for ratio_key, (tap_loss, thru_loss) in SPLITTER_DESBALANCEADO_LOSS.items():
        if ratio_key in div or ratio_key.replace("/", "-") in div:
            return thru_loss if puerto_no == 2 else tap_loss
    return SPLITTER_LOSS.get(div, 10.70)


def formato_splitter_label(d: FtthDispositivo, db: Optional[Session] = None, tipos_cache: Optional[Dict[int, Any]] = None) -> str:
    """
    Formato unificado y simplificado para splitters en la trazabilidad:
    'Splitter: [Nombre] · [Ratio] · [Clase AF/AC] · [Etiqueta]'
    """
    props = d.propiedades if isinstance(d.propiedades, dict) else {}
    clase = props.get("clase")
    if not clase and d.tipo_id:
        if tipos_cache is not None and d.tipo_id in tipos_cache:
            t = tipos_cache[d.tipo_id]
        elif db is not None:
            t = db.get(FtthTipo, d.tipo_id) if hasattr(db, "get") else None
        else:
            t = None
        if t and getattr(t, "propiedades", None) and isinstance(t.propiedades, dict):
            clase = t.propiedades.get("clase")
    if not clase:
        clase = "AC" if props.get("cliente") else "AF"

    ratio = d.division or props.get("relacion_division") or "1x8"
    etq = props.get("etiqueta") or (props.get("etiquetas")[0] if isinstance(props.get("etiquetas"), list) and props.get("etiquetas") else None)

    nom = (d.serie or f"Splitter #{d.id}").strip()
    prefix = "" if nom.lower().startswith("splitter") else "Splitter: "
    if prefix == "" and not nom.lower().startswith("splitter:"):
        prefix = "Splitter: "
        lbl = f"Splitter: {nom} · {ratio} · {str(clase).upper()}"
    else:
        lbl = f"{prefix}{nom} · {ratio} · {str(clase).upper()}"

    if etq:
        lbl += f" · {etq}"
    return lbl


def _nombre_contenedor(elem: Optional[FtthElemento]) -> Optional[str]:
    """Obtiene la etiqueta del contenedor exterior (Caja NAP, Manga) para la traza."""
    if not elem:
        return None
    cat = str(elem.categoria or "").lower().replace("_", "").replace("-", "").replace(" ", "")
    props = elem.propiedades_instancia if isinstance(elem.propiedades_instancia, dict) else {}
    num = props.get("numero") if props.get("numero") is not None else props.get("number")
    nom = (props.get("nombre") or props.get("name") or "").strip()

    if "cajanap" in cat or "nap" in cat or "caja" in cat:
        etq = f"CAJA NAP #{num}" if num is not None else (nom or f"CAJA NAP #{elem.id}")
        return f"{etq} ▼"
    elif "manga" in cat:
        etq = f"MANGA #{num}" if num is not None else (nom or f"MANGA #{elem.id}")
        return f"{etq} ▼"
    return None


def _puertos_de_empalme(emp: FtthEmpalme) -> List[int]:
    """Extrae todos los IDs de FtthPuerto involucrados en un empalme/jumper (sin importar dirección)."""
    props = emp.propiedades if isinstance(emp.propiedades, dict) else {}
    candidatos = [
        emp.puerto_id,
        props.get("puerto_id"),
        props.get("puerto_origen_id"),
        props.get("puerto_destino_id"),
        -emp.fibra_a_id if (emp.fibra_a_id and emp.fibra_a_id < 0) else None,
        -emp.fibra_b_id if (emp.fibra_b_id and emp.fibra_b_id < 0) else None,
    ]
    resultado: List[int] = []
    for c in candidatos:
        try:
            val = int(c)
            if val > 0 and val not in resultado:
                resultado.append(val)
        except (TypeError, ValueError):
            continue
    return resultado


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
                att_spl = float(dev.atenuacion_db) if getattr(dev, "atenuacion_db", None) is not None else perdida_splitter(dev.division)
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
                                att_port = perdida_splitter(div, puerto_no=p_num)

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


def trazar_continuidad_externa(db: Session, fibra_id: int, nodo_origen_id: int = 0) -> Dict[str, Any]:
    """
    Rastrea de extremo a extremo la continuidad óptica bidireccional de un hilo de fibra,
    atravesando todas las fusiones, conectores y jumpers a través de múltiples nodos.
    Devuelve los cable_ids involucrados, los nodos_ids, el listado de hilos y el camino óptico.
    """
    fibra_ini = db.get(FtthCableFibra, fibra_id)
    if not fibra_ini:
        return {"cable_ids": [], "nodos_ids": [], "hilos": [], "pasos": []}

    cables_set: Set[int] = set()
    nodos_set: Set[int] = set()
    if nodo_origen_id:
        nodos_set.add(nodo_origen_id)

    cola_fibras = [fibra_id]
    visitados_fibras = {fibra_id}
    visitados_puertos: Set[int] = set()
    visitados_empalmes: Set[int] = set()
    pasos: List[str] = []

    while cola_fibras:
        fid = cola_fibras.pop(0)
        f = db.get(FtthCableFibra, fid)
        if f and f.elemento_id:
            cables_set.add(f.elemento_id)

        # Buscar todos los empalmes que involucren a esta fibra
        empalmes = (
            db.query(FtthEmpalme)
            .filter(
                or_(
                    FtthEmpalme.fibra_a_id == fid,
                    FtthEmpalme.fibra_b_id == fid,
                )
            )
            .all()
        )

        for emp in empalmes:
            if emp.id in visitados_empalmes:
                continue
            visitados_empalmes.add(emp.id)
            if emp.nodo_id:
                nodos_set.add(emp.nodo_id)

            # Caso 1: Fusión fibra con fibra
            otro_fid = emp.fibra_b_id if emp.fibra_a_id == fid else emp.fibra_a_id
            if otro_fid and otro_fid > 0 and otro_fid not in visitados_fibras:
                visitados_fibras.add(otro_fid)
                cola_fibras.append(otro_fid)
                f_otro = db.get(FtthCableFibra, otro_fid)
                c_nom = f"Cable #{f_otro.elemento_id}" if f_otro else "Cable"
                pasos.append(f"Fusión en Nodo #{emp.nodo_id}: Hilo {fid} ➔ {c_nom} Hilo {otro_fid}")

            # Caso 2: Conexión con un puerto (ODF, Splitter, etc.)
            p_id = emp.puerto_id
            if p_id and p_id not in visitados_puertos:
                visitados_puertos.add(p_id)
                puerto = db.get(FtthPuerto, p_id)
                if puerto:
                    dev = db.get(FtthDispositivo, puerto.dispositivo_id)
                    dev_tipo = (dev.tipo or "").upper() if dev else "EQUIPO"
                    if "SPLITTER" in dev_tipo and dev:
                        spl_lbl = formato_splitter_label(dev, db)
                        if spl_lbl not in pasos:
                            pasos.append(spl_lbl)
                    else:
                        pasos.append(f"Conexión en Nodo #{emp.nodo_id}: {dev_tipo} Puerto {puerto.puerto_no}")

                    # Si es Splitter IN -> OUTs o OUT -> IN
                    if "SPLITTER" in dev_tipo:
                        p_dir = str(puerto.direccion or "").upper()
                        if p_dir == "IN":
                            outs = db.query(FtthPuerto).filter(
                                FtthPuerto.dispositivo_id == dev.id,
                                FtthPuerto.direccion == "OUT"
                            ).all()
                            for out_p in outs:
                                if out_p.id not in visitados_puertos:
                                    visitados_puertos.add(out_p.id)
                                    # Seguir empalmes de salida del splitter
                                    emp_outs = db.query(FtthEmpalme).filter(
                                        or_(
                                            FtthEmpalme.puerto_id == out_p.id,
                                            FtthEmpalme.fibra_a_id == -out_p.id
                                        )
                                    ).all()
                                    for eo in emp_outs:
                                        if eo.id not in visitados_empalmes:
                                            visitados_empalmes.add(eo.id)
                                            target_fid = eo.fibra_b_id if (eo.fibra_b_id and eo.fibra_b_id > 0) else (eo.fibra_a_id if (eo.fibra_a_id and eo.fibra_a_id > 0) else None)
                                            if target_fid and target_fid not in visitados_fibras:
                                                visitados_fibras.add(target_fid)
                                                cola_fibras.append(target_fid)
                        elif p_dir == "OUT":
                            in_p = db.query(FtthPuerto).filter(
                                FtthPuerto.dispositivo_id == dev.id,
                                FtthPuerto.direccion == "IN"
                            ).first()
                            if in_p and in_p.id not in visitados_puertos:
                                visitados_puertos.add(in_p.id)
                                emp_ins = db.query(FtthEmpalme).filter(
                                    or_(
                                        FtthEmpalme.puerto_id == in_p.id,
                                        FtthEmpalme.fibra_a_id == -in_p.id
                                    )
                                ).all()
                                for ei in emp_ins:
                                    if ei.id not in visitados_empalmes:
                                        visitados_empalmes.add(ei.id)
                                        target_fid = ei.fibra_a_id if (ei.fibra_a_id and ei.fibra_a_id > 0) else (ei.fibra_b_id if (ei.fibra_b_id and ei.fibra_b_id > 0) else None)
                                        if target_fid and target_fid not in visitados_fibras:
                                            visitados_fibras.add(target_fid)
                                            cola_fibras.append(target_fid)

                    # Si es ODF o Switch con jumpers a otro puerto
                    jumpers = db.query(FtthEmpalme).filter(
                        or_(
                            FtthEmpalme.puerto_id == p_id,
                            FtthEmpalme.fibra_a_id == -p_id,
                            FtthEmpalme.fibra_b_id == -p_id
                        )
                    ).all()
                    for j in jumpers:
                        if j.id not in visitados_empalmes:
                            visitados_empalmes.add(j.id)
                            jprops = j.propiedades if isinstance(j.propiedades, dict) else {}
                            orig_pid = jprops.get("puerto_origen_id") or (-j.fibra_a_id if (j.fibra_a_id and j.fibra_a_id < 0) else None)
                            target_pid = j.puerto_id if j.puerto_id != p_id else orig_pid
                            if target_pid and target_pid not in visitados_puertos:
                                visitados_puertos.add(target_pid)
                                # Ver si este puerto tiene otra fibra conectada
                                emp_f = db.query(FtthEmpalme).filter(
                                    or_(
                                        FtthEmpalme.puerto_id == target_pid,
                                        FtthEmpalme.fibra_a_id == -target_pid
                                    )
                                ).all()
                                for ef in emp_f:
                                    if ef.id not in visitados_empalmes:
                                        visitados_empalmes.add(ef.id)
                                        tf = ef.fibra_a_id if (ef.fibra_a_id and ef.fibra_a_id > 0) else (ef.fibra_b_id if (ef.fibra_b_id and ef.fibra_b_id > 0) else None)
                                        if tf and tf not in visitados_fibras:
                                            visitados_fibras.add(tf)
                                            cola_fibras.append(tf)

    # También incluir los cables del trazo hacia la central/origen calculados por trazar_hilo
    traza_origen = trazar_hilo(db, fibra_id, nodo_origen_id or 0)
    if traza_origen:
        for cid in traza_origen.get("cable_ids") or []:
            cables_set.add(cid)
        for nid in traza_origen.get("nodos_ids") or []:
            nodos_set.add(nid)
        for fid in traza_origen.get("fibras_ids") or []:
            visitados_fibras.add(fid)
        for step in traza_origen.get("ruta") or []:
            if step not in pasos:
                pasos.insert(0, step)

    hilos_info = []
    for fid in visitados_fibras:
        fib_row = db.get(FtthCableFibra, fid)
        if fib_row:
            hilos_info.append({
                "fibra_id": fib_row.id,
                "cable_id": fib_row.elemento_id,
                "hilo_num": fib_row.hilo_global_no,
                "color": fib_row.color,
                "color_hex": fib_row.color_hex,
            })

    return {
        "cable_ids": sorted(cables_set),
        "nodos_ids": sorted(nodos_set),
        "hilos": hilos_info,
        "empalmes_ids": sorted(visitados_empalmes),
        "pasos": pasos,
    }


def _vertice_extremo(fibra_id, props):
    """Extremo 'origen' de un empalme: ('f', id) o ('p', id)."""
    props = props if isinstance(props, dict) else {}
    if fibra_id and fibra_id > 0:
        return ("f", fibra_id)
    pid = props.get("puerto_origen_id") or (-fibra_id if fibra_id and fibra_id < 0 else None)
    return ("p", int(pid)) if pid else None


def trazar_luz_direccional(db: Session, fibra_id: Optional[int] = None,
                           puerto_id: Optional[int] = None,
                           empalme_id: Optional[int] = None,
                           direccion: str = "right") -> Dict[str, Any]:
    """
    Paso de luz con sentido REAL, anclado en la OLT (independiente de las etiquetas
    entrada/salida de cada cable, que no son fiables):

      · left  = hacia el origen (disminuye la distancia a la OLT)
      · right = hacia los clientes (aumenta la distancia a la OLT)

    Grafo: vertices = hilos y puertos; aristas = empalmes/conectores/jumpers y,
    dentro de un splitter, IN -> OUT. La distancia se calcula desde los puertos
    de las OLT. Un hilo es UN vertice (recorre todo su cable), por eso un hilo que
    sale de la caja solo ilumina su cable y lo que hay al otro extremo.
    """
    from collections import deque
    izquierda = str(direccion).lower() in ("left", "l")
    emps = db.query(FtthEmpalme).all()
    puertos = {p.id: p for p in db.query(FtthPuerto).all()}
    disps = {d.id: d for d in db.query(FtthDispositivo).all()}

    ady: Dict[Tuple[str, int], List[Tuple[Tuple[str, int], int]]] = {}
    emp_por_id: Dict[int, Any] = {}

    def extremos(e):
        u = _vertice_extremo(e.fibra_a_id, e.propiedades)
        if e.puerto_id:
            v = ("p", e.puerto_id)
        elif e.fibra_b_id and e.fibra_b_id > 0:
            v = ("f", e.fibra_b_id)
        else:
            v = None
        return u, v

    for e in emps:
        emp_por_id[e.id] = e
        u, v = extremos(e)
        if u and v:
            ady.setdefault(u, []).append((v, e.id))
            ady.setdefault(v, []).append((u, e.id))

    # Splitters: IN -> OUT (aristas internas)
    abajo: Dict[Tuple[str, int], List[Tuple[str, int]]] = {}
    arriba: Dict[Tuple[str, int], List[Tuple[str, int]]] = {}
    por_disp: Dict[int, List[Any]] = {}
    for p in puertos.values():
        por_disp.setdefault(p.dispositivo_id, []).append(p)
    for did, lista in por_disp.items():
        d = disps.get(did)
        if not d or "SPLITTER" not in str(d.tipo or "").upper():
            continue
        ins = [p for p in lista if str(p.direccion or "").upper() == "IN"]
        outs = [p for p in lista if str(p.direccion or "").upper() == "OUT"]
        for pi in ins:
            for po in outs:
                abajo.setdefault(("p", pi.id), []).append(("p", po.id))
                arriba.setdefault(("p", po.id), []).append(("p", pi.id))

    # Distancia desde las OLT (BFS multi-origen, siempre hacia clientes)
    dist: Dict[Tuple[str, int], int] = {}
    cola = deque()
    for p in puertos.values():
        d = disps.get(p.dispositivo_id)
        if d and str(d.tipo or "").upper() == "OLT":
            dist[("p", p.id)] = 0
            cola.append(("p", p.id))
    while cola:
        u = cola.popleft()
        for v in [x for x, _ in ady.get(u, [])] + abajo.get(u, []):
            if v not in dist:
                dist[v] = dist[u] + 1
                cola.append(v)

    # ── Orientación de una conexión cuando NO hay OLT que la fije ──────────────
    # Prioridad: 1) IN/OUT de splitter  2) lado entrada/salida marcado en la caja
    #            3) orden de creación a -> b (se avisa como "incierto")
    inciertos: Set[int] = set()
    cache_cable: Dict[int, Any] = {}

    def lado_de_fibra(fid: int, nodo_id: Optional[int]) -> Optional[str]:
        f = db.get(FtthCableFibra, fid)
        if not f or not nodo_id:
            return None
        cable = cache_cable.get(f.elemento_id)
        if cable is None:
            cable = db.get(FtthElemento, f.elemento_id)
            cache_cable[f.elemento_id] = cable
        if not cable:
            return None
        if cable.extremo_A_id == nodo_id:
            ext = "A"
        elif cable.extremo_B_id == nodo_id:
            ext = "B"
        else:
            return None
        v = str((cable.propiedades_instancia or {}).get("lado_" + ext) or "").strip().lower()
        if v in ("entrada", "salida"):
            return v
        return "entrada" if ext == "B" else "salida"

    def fluye_u_a_v(u, v, eid) -> bool:
        """True si la luz 'hacia clientes' va de u a v por esa conexión."""
        # 0) equipos de POP (OLT / ODF / switch): su puerto es el lado origen
        def rango(x):
            if x[0] != "p":
                return None
            px = puertos.get(x[1])
            dx = disps.get(px.dispositivo_id) if px else None
            return {"OLT": 0, "ODF": 1, "SWITCH": 1}.get(str(getattr(dx, "tipo", "") or "").upper())
        ru, rv = rango(u), rango(v)
        if ru is not None and (rv is None or ru < rv):
            return True
        if rv is not None and (ru is None or rv < ru):
            return False
        # 1) splitter: IN es el lado origen, OUT el lado clientes
        for x, y, directo in ((u, v, True), (v, u, False)):
            if x[0] == "p":
                px = puertos.get(x[1])
                dx = disps.get(px.dispositivo_id) if px else None
                if dx and "SPLITTER" in str(dx.tipo or "").upper():
                    d = str(px.direccion or "").upper()
                    if d == "OUT":
                        return directo          # sale de OUT hacia y
                    if d == "IN":
                        return not directo      # y llega a IN
        # 2) lado marcado del cable en esa caja
        e = emp_por_id[eid]
        lu = lado_de_fibra(u[1], e.nodo_id) if u[0] == "f" else None
        lv = lado_de_fibra(v[1], e.nodo_id) if v[0] == "f" else None
        if lu == "entrada" and lv != "entrada":
            return True
        if lu == "salida" and lv != "salida":
            return False
        if lv == "salida" and lu != "salida":
            return True
        if lv == "entrada" and lu != "entrada":
            return False
        # 3) orden de creación (a -> b), se marca como incierto
        inciertos.add(eid)
        u0, _ = extremos(e)
        return u0 == u

    emp_ids: Set[int] = set()
    inicio: List[Tuple[str, int]] = []
    if empalme_id and empalme_id in emp_por_id:
        e = emp_por_id[empalme_id]
        emp_ids.add(e.id)
        ext = [x for x in extremos(e) if x]
        inicio = list(ext)
        if len(ext) == 2 and ext[0] in dist and ext[1] in dist:
            mayor, menor = (ext[0], ext[1]) if dist[ext[0]] >= dist[ext[1]] else (ext[1], ext[0])
            semilla = [menor if izquierda else mayor]
        else:
            if len(ext) == 2:
                a_b = fluye_u_a_v(ext[0], ext[1], e.id)
                arriba_, abajo_ = (ext[0], ext[1]) if a_b else (ext[1], ext[0])
                semilla = [arriba_ if izquierda else abajo_]
            else:
                semilla = list(ext)
    else:
        if fibra_id:
            inicio.append(("f", fibra_id))
        if puerto_id:
            inicio.append(("p", puerto_id))
        semilla = list(inicio)

    visitados: Set[Tuple[str, int]] = set(inicio) | set(semilla)
    orden_visita: List[Tuple[str, int]] = []
    for s in semilla:
        if s not in orden_visita:
            orden_visita.append(s)
    cola = deque(semilla)
    interno = arriba if izquierda else abajo
    while cola:
        u = cola.popleft()
        du = dist.get(u)
        cand: List[Tuple[Tuple[str, int], Optional[int]]] = []
        for v, eid in ady.get(u, []):
            dv = dist.get(v)
            if du is None or dv is None:
                # Fuera del arbol de la OLT: sin sentido conocido; se usa a -> b como bajada
                if fluye_u_a_v(u, v, eid) != izquierda:
                    cand.append((v, eid))
            elif (dv < du) if izquierda else (dv > du):
                cand.append((v, eid))
        for v in interno.get(u, []):
            cand.append((v, None))
        for v, eid in cand:
            if eid:
                emp_ids.add(eid)
            if v not in visitados:
                visitados.add(v)
                orden_visita.append(v)
                cola.append(v)

    fibras = sorted(i for t, i in visitados if t == "f")
    ports = sorted(i for t, i in visitados if t == "p")
    cables: Set[int] = set()
    hilos_iluminados: List[Dict[str, Any]] = []
    for fid in fibras:
        f = db.get(FtthCableFibra, fid)
        if f:
            cables.add(f.elemento_id)
            hilos_iluminados.append({
                "cable_id": f.elemento_id,
                "hilo_num": f.hilo_global_no,
                "fibra_id": f.id,
            })

    tipos_cache = {t.id: t for t in db.query(FtthTipo).all()}
    puertos_con_empalme: Set[int] = set()
    puertos_hacia_fibra: Set[int] = set()
    for eid in emp_ids:
        e = emp_por_id.get(eid)
        if e:
            if e.puerto_id:
                puertos_con_empalme.add(e.puerto_id)
                if (e.fibra_a_id and e.fibra_a_id > 0) or (e.fibra_b_id and e.fibra_b_id > 0):
                    puertos_hacia_fibra.add(e.puerto_id)
            props = e.propiedades if isinstance(e.propiedades, dict) else {}
            pid_orig = props.get("puerto_origen_id") or (-e.fibra_a_id if (e.fibra_a_id and e.fibra_a_id < 0) else None)
            pid_dest = props.get("puerto_destino_id") or (-e.fibra_b_id if (e.fibra_b_id and e.fibra_b_id < 0) else None)
            if pid_orig:
                puertos_con_empalme.add(int(pid_orig))
                if (e.fibra_b_id and e.fibra_b_id > 0):
                    puertos_hacia_fibra.add(int(pid_orig))
            if pid_dest:
                puertos_con_empalme.add(int(pid_dest))
                if (e.fibra_a_id and e.fibra_a_id > 0):
                    puertos_hacia_fibra.add(int(pid_dest))

    pasos: List[str] = []
    splitters_vistos: Set[int] = set()
    contenedores_vistos: Set[int] = set()
    cache_elem: Dict[int, Any] = {}

    for vert in orden_visita:
        if vert[0] == "p":
            p = puertos.get(vert[1])
            d = disps.get(p.dispositivo_id) if p else None
            d_tipo = str(d.tipo or "").upper() if d else ""

            if "SPLITTER" in d_tipo and d:
                # 0. Si el splitter está alojado en una Caja NAP o Manga, emitir la cabecera del contenedor antes
                elem_id = d.elemento_id
                if elem_id and elem_id not in contenedores_vistos:
                    elem = cache_elem.get(elem_id)
                    if elem is None:
                        elem = db.get(FtthElemento, elem_id)
                        cache_elem[elem_id] = elem
                    c_header = _nombre_contenedor(elem)
                    if c_header:
                        contenedores_vistos.add(elem_id)
                        if c_header not in pasos:
                            pasos.append(c_header)

                # 1. Registrar el splitter condensado (nombre · ratio · clase AF/AC · etiqueta)
                if d.id not in splitters_vistos:
                    splitters_vistos.add(d.id)
                    desc_spl = formato_splitter_label(d, db, tipos_cache)
                    if elem_id and elem_id in contenedores_vistos:
                        desc_spl = f"↳ {desc_spl}"
                    if desc_spl not in pasos:
                        pasos.append(desc_spl)

                p_dir = str(p.direccion or "").upper()
                if p_dir == "OUT":
                    # Si no tiene conexión activa downstream en la traza, omitir (no mostrar puertos vacíos)
                    if p.id not in puertos_con_empalme:
                        continue
                    # Si conecta hacia un cable/fibra exterior, indicar el puerto OUT que alimenta dicho cable
                    if p.id in puertos_hacia_fibra:
                        p_desc = f"{d.serie or 'Splitter'} · Puerto OUT {p.puerto_no or p.etiqueta or ''}".strip()
                        if elem_id and elem_id in contenedores_vistos:
                            p_desc = f"↳ {p_desc}"
                        if p_desc not in pasos:
                            pasos.append(p_desc)
                continue

            dev_nom = d.serie or (d.tipo or "Equipo").upper() if d else "Puerto"
            etq = (p.etiqueta or "").strip()
            if not etq:
                if "ODF" in d_tipo:
                    etq = f"P{p.puerto_no}" if p.puerto_no else f"P#{p.id}"
                elif "SPLITTER" in d_tipo:
                    p_dir = str(p.direccion or "").upper()
                    etq = f"{p_dir} {p.puerto_no or ''}".strip()
                else:
                    p_dir = p.direccion or ""
                    etq = f"{p_dir} {p.puerto_no or ''}".strip() or f"#{p.id}"
            p_desc = etq if etq.lower().startswith("puerto") else f"Puerto {etq}"
            desc = f"{dev_nom} · {p_desc}"
            if desc not in pasos:
                pasos.append(desc)
        elif vert[0] == "f":
            f = db.get(FtthCableFibra, vert[1])
            if f:
                cable = cache_cable.get(f.elemento_id)
                if cable is None:
                    cable = db.get(FtthElemento, f.elemento_id)
                    cache_cable[f.elemento_id] = cable
                c_nom = ((cable.propiedades_instancia or {}).get("nombre")
                         or (cable.propiedades_instancia or {}).get("name")
                         or (cable.tipo.nombre_id if cable and cable.tipo else None)
                         or f"Cable #{f.elemento_id}")
                col = f" ({f.color})" if f.color else ""
                desc = f"{c_nom} · Hilo {f.hilo_global_no}{col}"
                if desc not in pasos:
                    pasos.append(desc)

    nodos = sorted({emp_por_id[i].nodo_id for i in emp_ids if emp_por_id[i].nodo_id})
    return {
        "direccion": "left" if izquierda else "right",
        "fibras_ids": fibras,
        "puertos_ids": ports,
        "empalmes_ids": sorted(emp_ids),
        "cable_ids": sorted(cables),
        "nodos_ids": nodos,
        "hilos_iluminados": hilos_iluminados,
        "pasos": pasos,
        "inciertos": sorted(inciertos),
    }
