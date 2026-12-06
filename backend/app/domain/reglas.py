"""Validador ÚNICO de conexiones (dominio puro).

No importa FastAPI ni SQLAlchemy: recibe diccionarios y lanza errores de dominio.
Es el que usa todo comando de escritura (Fase 3.1).

Fuente de verdad: `frontend/pop_gestor_v25.html` → PORT_TABLE (~724),
DOMAIN (~735), validateStep (~760-796), canBeOrigin (~746).
Este módulo es su traducción, leyendo `reglas_conexion.json`.

Extremos: {"tipo": "CABLE|OLT|ODF|SPLITTER|SWITCH", "eq_id": int,
           "puerto": "PON 1" | "OUT 3" | "HILO 12" | "ODF-01", "cara": "A"|"B"|None}
"""
import json
import os
import re
from functools import lru_cache
from typing import Optional, Any

from .errores import ErrorRegla

RUTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "reglas_conexion.json")


@lru_cache(maxsize=1)
def reglas() -> dict:
    with open(RUTA, encoding="utf-8") as archivo:
        return json.load(archivo)


@lru_cache(maxsize=1)
def _tabla_puertos():
    return [(fila, re.compile(fila["patron"])) for fila in reglas()["puertos"]]


def info_puerto(tipo_equipo: str, puerto: str) -> dict:
    """kind/dominio/origen de un puerto, igual que PORT_TABLE del HTML."""
    for fila, patron in _tabla_puertos():
        if fila["tipo_equipo"] == tipo_equipo and patron.search(str(puerto or "")):
            return fila
    return {"kind": "?", "dominio": None, "activo": False, "es_origen": False}


def rol(extremo: dict) -> str:
    tipo = extremo["tipo"]
    if tipo == "CABLE":
        return "cable"
    if tipo == "ODF":
        return "odfB" if (extremo.get("cara") or "A").upper() == "B" else "odfA"
    return "dev"


def clave(extremo: dict) -> str:
    return f"{extremo['tipo']}:{extremo['eq_id']}:{extremo.get('puerto')}:{extremo.get('cara') or ''}"


def _kind(extremo: dict) -> str:
    if extremo["tipo"] == "CABLE":
        return "HILO"
    return info_puerto(extremo["tipo"], extremo.get("puerto"))["kind"]


def dominio_de(extremo: dict) -> Optional[str]:
    return info_puerto(extremo["tipo"], extremo.get("puerto")).get("dominio")


def perdida_splitter(division: Optional[str], puerto_no: Optional[int] = None) -> float:
    """Pérdida teórica del splitter según su división (1x8 → 10.7 dB, 10/90 → 10.6/0.8 dB)."""
    div = str(division or "").strip().lower().replace(":", "x")
    spl_data = reglas()["splitters"]
    tabla_bal = spl_data.get("divisiones_balanceadas", {})
    if div in tabla_bal:
        return float(tabla_bal[div])
    tabla_desb = spl_data.get("divisiones_desbalanceadas", {})
    for ratio_k, vals in tabla_desb.items():
        if ratio_k in div or ratio_k.replace("/", "-") in div:
            return float(vals["thru"]) if puerto_no == 2 else float(vals["tap"])
    return float(tabla_bal.get(div, reglas()["perdidas_db"]["splitter_por_defecto"]))


def estado_potencia(senal: Optional[str], dbm: Optional[float], cobre: bool = False) -> str:
    """'ok' | 'low' | 'high' según los umbrales del dominio (powerState del HTML)."""
    if cobre or dbm is None or senal not in reglas()["dominios"]:
        return "ok"
    umbral = reglas()["dominios"][senal]
    minimo, maximo = umbral.get("min_dbm"), umbral.get("max_dbm")
    if minimo is not None and dbm < minimo:
        return "low"
    if maximo is not None and dbm > maximo:
        return "high"
    return "ok"


def _error(regla_id: str, detalle=None) -> ErrorRegla:
    mensaje = next((r["mensaje_es"] for r in reglas()["reglas"] if r["id"] == regla_id),
                   "Regla de conexión no cumplida.")
    return ErrorRegla(mensaje, detalle, codigo=regla_id)


def validar_conexion(a: dict, b: dict, contexto: Optional[dict] = None) -> dict:
    """Único validador (equivalente a `validateStep` del HTML).

    Devuelve {"ok": True, "dominio": ..., "extension": bool} o lanza ErrorRegla.
    """
    contexto = contexto or {}
    if clave(a) == clave(b):
        raise ErrorRegla("Origen y destino son el mismo puerto.", codigo="mismo_puerto")

    ka, kb = _kind(a), _kind(b)
    ra, rb = rol(a), rol(b)
    par = "+".join(sorted([ra, rb]))
    pares_ok = reglas()["reglas"][1]["pares_ok"]
    mismo_equipo = str(a["eq_id"]) == str(b["eq_id"])
    if par not in pares_ok and not (par == "dev+dev" and not mismo_equipo):
        raise _error("combinacion_valida", f"{ra} ↔ {rb}")

    if (ka == "RJ45" or kb == "RJ45") and ka != kb:
        raise _error("rj45_solo_rj45")

    ocupados = set(contexto.get("ocupados") or [])
    for c in (contexto.get("conexiones") or []):
        if c.get("from"):
            ocupados.add(clave(c["from"]))
        if c.get("to"):
            ocupados.add(clave(c["to"]))
    for extremo in (a, b):
        if clave(extremo) in ocupados:
            raise _error("puerto_libre", clave(extremo))

    splitters = [e for e in (a, b) if e["tipo"] == "SPLITTER"]
    extension = False
    if splitters:
        permitidos = set(reglas()["splitters"]["conecta_con"])

        def _aceptado(otro: dict) -> bool:
            kind = _kind(otro)
            if kind in permitidos:
                return True
            # Extensión v26: OUT del splitter → hilo de cable (cajas y mangas).
            return kind == "HILO" and otro["tipo"] == "CABLE"

        if not all(_aceptado(e) for e in (a, b)):
            raise _error("splitter_conexiones")
        for splitter in splitters:
            otro = b if splitter is a else a
            es_entrada = str(splitter.get("puerto", "")).upper() == "IN"
            # Igual que el HTML: si al splitter le llega una PON o un cable de
            # calle, tiene que entrar por IN.
            if _kind(otro) in ("PON", "HILO") and not es_entrada:
                raise _error("splitter_entrada_in")
            if _kind(otro) == "PON":
                clase = (contexto.get("clase_splitter") or {}).get(clave(splitter), "AF")
                if str(clase).upper() == "AC":
                    raise _error("splitter_af_para_pon")
            if _kind(otro) == "HILO" and otro["tipo"] == "CABLE" and not es_entrada:
                extension = True
        if len(splitters) == 2:
            primera = str(splitters[0].get("puerto", "")).upper()
            segunda = str(splitters[1].get("puerto", "")).upper()
            if primera == segunda:
                raise _error("splitter_out_a_in")

    if kb == "PON":
        # El HTML permite PON como DESTINO solo en "vista de subida": cuando la
        # traza nace en un hilo de cable marcado como señal de ACCESO.
        en_subida = bool(contexto.get("vista_subida")) or (
            contexto.get("es_origen") and ka == "HILO"
            and contexto.get("senal") == "ACCESO"
        )
        if not en_subida:
            raise _error("pon_solo_subida")
    if ka == "PON" and not contexto.get("es_origen", True):
        raise _error("pon_es_origen")

    # `asOrigin` del HTML: el extremo de origen tiene que poder serlo (canBeOrigin).
    # Va ANTES de los dominios, igual que en `validateStep`.
    if contexto.get("es_origen"):
        info_origen = info_puerto(a["tipo"], a.get("puerto"))
        if not info_origen.get("es_origen"):
            raise ErrorRegla(
                "El origen debe ser una PON/SFP/RJ45 de OLT o switch, o un hilo de "
                "cable. El ODF y el splitter solo transmiten la señal.",
                codigo="origen_no_valido",
            )
        if info_origen.get("requiere_senal") and not contexto.get("senal"):
            raise ErrorRegla(
                "Indica qué tipo de señal entra por este hilo (ACCESO o ENLACE).",
                codigo="senal_requerida",
            )

    # Validación de lazo y orígenes sobre el grafo de la cadena (P-009)
    conexiones = contexto.get("conexiones")
    if conexiones is not None:
        splitters_info = contexto.get("splitters_info") or {}
        cad_a = cadena_de(a, conexiones, splitters_info)
        cad_b = cadena_de(b, conexiones, splitters_info)

        # 1. Lazo cerrado dentro de la misma cadena
        if clave(b) in cad_a:
            raise _error("sin_lazos")

        # 2. Orígenes en la cadena
        es_origen = bool(contexto.get("es_origen", False))
        origenes_cad = origenes_en([a, b], conexiones, splitters_info)
        if es_origen:
            if origenes_cad:
                raise _error("un_solo_origen")
        else:
            if len(origenes_cad) > 1:
                raise _error("un_solo_origen")

        # 3. Dominios no se mezclan
        doms = set(dominios_activos(a, conexiones, splitters_info))
        doms.update(dominios_activos(b, conexiones, splitters_info))
        if es_origen:
            dA = info_puerto(a["tipo"], a.get("puerto")).get("dominio") or contexto.get("senal")
            if dA:
                doms.add(dA)
        else:
            dA = dominio_de_cadena(a, conexiones, splitters_info)
            if dA:
                doms.add(dA)
        dB = dominio_de_cadena(b, conexiones, splitters_info)
        if dB:
            doms.add(dB)

        if len(doms) > 1:
            raise _error("dominios_no_se_mezclan", sorted(doms))

        # 4. Splitters en enlaces de datos
        if "ENLACE" in doms:
            tiene_splitter = any(
                ":SPLITTER:" in k for k in (cad_a | cad_b)
            ) or a["tipo"] == "SPLITTER" or b["tipo"] == "SPLITTER"
            if tiene_splitter:
                raise _error("splitter_solo_optico")

        return {"ok": True, "dominio": next(iter(doms), None), "extension": extension}

    cadena = set(contexto.get("cadena") or [])
    if clave(b) in cadena and clave(a) in cadena:
        raise _error("sin_lazos")

    dominios = set(contexto.get("dominios") or [])
    if contexto.get("senal") and not dominio_de(a):
        dominios.add(contexto["senal"])
    for extremo in (a, b):
        dominio = dominio_de(extremo)
        if dominio:
            dominios.add(dominio)
    if len(dominios) > 1:
        raise _error("dominios_no_se_mezclan", sorted(dominios))
    if "ENLACE" in dominios and splitters:
        raise _error("splitter_solo_optico")

    if len(set(contexto.get("origenes") or [])) > 1:
        raise _error("un_solo_origen")

    return {"ok": True, "dominio": next(iter(dominios), None), "extension": extension}


def cadena_de(extremo: dict, conexiones: list, splitters_info: Optional[dict] = None) -> set:
    splitters_info = splitters_info or {}
    start_key = clave(extremo)
    seen = {start_key}
    queue = [dict(extremo)]

    def _otro_extremo(ep: dict) -> Optional[dict]:
        k = clave(ep)
        for c in conexiones:
            cf = c.get("from") or {}
            ct = c.get("to") or {}
            if clave(cf) == k:
                return ct
            if clave(ct) == k:
                return cf
        return None

    def _agregar(ep: dict):
        k = clave(ep)
        if k not in seen:
            seen.add(k)
            queue.append(dict(ep))

    while queue:
        cur = queue.pop(0)
        otro = _otro_extremo(cur)
        if otro:
            _agregar(otro)
        tipo = cur.get("tipo")
        if tipo == "ODF":
            cara_actual = (cur.get("cara") or "A").upper()
            otra_cara = "B" if cara_actual == "A" else "A"
            _agregar({
                "tipo": "ODF",
                "eq_id": cur["eq_id"],
                "puerto": cur["puerto"],
                "cara": otra_cara,
                "fibra_id": cur.get("fibra_id"),
                "puerto_id": cur.get("puerto_id"),
            })
        elif tipo == "SPLITTER":
            puerto = str(cur.get("puerto") or "").upper()
            eq_id = cur["eq_id"]
            num_outs = 8
            info = splitters_info.get(eq_id) or splitters_info.get(str(eq_id)) or {}
            if info.get("puertos_out"):
                num_outs = int(info["puertos_out"])
            if puerto == "IN":
                for i in range(1, num_outs + 1):
                    _agregar({
                        "tipo": "SPLITTER",
                        "eq_id": eq_id,
                        "puerto": f"OUT {i}",
                        "cara": None,
                    })
            elif puerto.startswith("OUT"):
                _agregar({
                    "tipo": "SPLITTER",
                    "eq_id": eq_id,
                    "puerto": "IN",
                    "cara": None,
                })
    return seen


def origenes_en(extremos: list, conexiones: list, splitters_info: Optional[dict] = None) -> list:
    out = {}
    for ep in extremos:
        cad = cadena_de(ep, conexiones, splitters_info)
        for c in conexiones:
            if c.get("origin"):
                cf = c.get("from") or {}
                kf = clave(cf)
                if kf in cad and kf not in out:
                    out[kf] = cf
    return list(out.values())


def dominio_de_origen(c: dict) -> Optional[str]:
    cf = c.get("from") or {}
    info = info_puerto(cf.get("tipo", ""), cf.get("puerto"))
    return info.get("dominio") or c.get("signal") or None


def conexion_origen_de(ep: dict, conexiones: list, splitters_info: Optional[dict] = None) -> Optional[dict]:
    cad = cadena_de(ep, conexiones, splitters_info)
    for c in conexiones:
        if c.get("origin"):
            kf = clave(c.get("from") or {})
            if kf in cad:
                return c
    return None


def dominio_de_cadena(ep: dict, conexiones: list, splitters_info: Optional[dict] = None) -> Optional[str]:
    oc = conexion_origen_de(ep, conexiones, splitters_info)
    return dominio_de_origen(oc) if oc else None


def dominios_activos(ep: dict, conexiones: list, splitters_info: Optional[dict] = None) -> set:
    doms = set()
    cad = cadena_de(ep, conexiones, splitters_info)
    for c in conexiones:
        for end in (c.get("from") or {}, c.get("to") or {}):
            if clave(end) in cad:
                info = info_puerto(end.get("tipo", ""), end.get("puerto"))
                if info.get("activo") and info.get("dominio"):
                    doms.add(info["dominio"])
    return doms


def calcular_energia(
    conexiones: list,
    splitters_info: Optional[dict] = None,
    perdidas_editadas: Optional[dict] = None,
) -> dict:
    splitters_info = splitters_info or {}
    perdidas_editadas = perdidas_editadas or {}
    loss_conn = 0.3
    loss_splice = 0.1

    res = {}

    def _conn_of(cur_ep: dict):
        k = clave(cur_ep)
        for c in conexiones:
            kf = clave(c.get("from") or {})
            kt = clave(c.get("to") or {})
            if kf == k or kt == k:
                return c
        return None

    def _split_loss(eq_id: Any) -> float:
        if eq_id in perdidas_editadas and perdidas_editadas[eq_id] is not None:
            return float(perdidas_editadas[eq_id])
        if str(eq_id) in perdidas_editadas and perdidas_editadas[str(eq_id)] is not None:
            return float(perdidas_editadas[str(eq_id)])
        info = splitters_info.get(eq_id) or splitters_info.get(str(eq_id)) or {}
        if info.get("perdida_db") is not None:
            return float(info["perdida_db"])
        div = str(info.get("division") or "").strip().lower().replace(":", "x")
        return perdida_splitter(div)

    def _split_n(eq_id: Any) -> int:
        info = splitters_info.get(eq_id) or splitters_info.get(str(eq_id)) or {}
        return int(info.get("puertos_out") or 8)

    def _tx_de(ep: dict, override_tx: Optional[float] = None) -> float:
        if override_tx is not None:
            return float(override_tx)
        kind = _kind(ep)
        tabla = reglas()["tx_por_defecto_dbm"]
        return float(tabla.get(kind, 0.0))

    def _walk(cur: dict, p: float, seen: set, dom: Optional[str], cu: bool):
        c = _conn_of(cur)
        if not c or c["id"] in seen:
            return
        seen.add(c["id"])
        is_from = (clave(c.get("from") or {}) == clave(cur))
        end = c.get("to") if is_from else c.get("from")
        pw = round(p - loss_conn, 2)

        cid = c["id"]
        if cid not in res:
            res[cid] = {
                "conn_id": cid,
                "power": pw,
                "domain": dom,
                "copper": cu,
                "state": estado_potencia(dom, pw, cu),
                "start": cur,
                "end": end,
            }

        if end.get("tipo") == "ODF":
            cara_actual = (end.get("cara") or "A").upper()
            otra_cara = "B" if cara_actual == "A" else "A"
            opp = {
                "tipo": "ODF",
                "eq_id": end["eq_id"],
                "puerto": end["puerto"],
                "cara": otra_cara,
            }
            _walk(opp, pw - loss_splice, seen, dom, cu)
        elif end.get("tipo") == "SPLITTER" and str(end.get("puerto", "")).upper() == "IN":
            loss = _split_loss(end["eq_id"])
            n_outs = _split_n(end["eq_id"])
            for i in range(1, n_outs + 1):
                out_ep = {
                    "tipo": "SPLITTER",
                    "eq_id": end["eq_id"],
                    "puerto": f"OUT {i}",
                    "cara": None,
                }
                _walk(out_ep, pw - loss, seen, dom, cu)

    for oc in conexiones:
        if oc.get("origin"):
            from_ep = oc.get("from") or {}
            info = info_puerto(from_ep.get("tipo", ""), from_ep.get("puerto"))
            dom = info.get("dominio") or oc.get("signal")
            cu = (info.get("medio") == "cobre" or info.get("kind") == "RJ45")
            tx = _tx_de(from_ep, oc.get("tx_dbm"))
            _walk(from_ep, tx, set(), dom, cu)

    return res


def validar_origen(extremo: dict, senal: Optional[str], contexto: Optional[dict] = None) -> str:
    """Marca un origen de señal (equivale a `canBeOrigin`). Devuelve el dominio."""
    contexto = contexto or {}
    info = info_puerto(extremo["tipo"], extremo.get("puerto"))
    if not info.get("es_origen"):
        raise ErrorRegla(
            "El origen debe ser una PON/SFP/RJ45 de OLT o switch, o un hilo de cable. "
            "El ODF y el splitter solo transmiten la señal.",
            codigo="origen_no_valido",
        )
    if info.get("requiere_senal") and senal not in reglas()["dominios"]:
        raise ErrorRegla("Indica qué tipo de señal entra por este hilo (ACCESO o ENLACE).",
                         codigo="senal_requerida")
    dominio = info.get("dominio") or senal
    if senal and info.get("dominio") and senal != info["dominio"]:
        raise ErrorRegla(f"Un puerto {info['kind']} solo transporta señal {info['dominio']}.",
                         codigo="senal_incompatible")
    otros = [d for d in (contexto.get("dominios") or []) if d and d != dominio]
    if dominio and otros:
        raise _error("dominios_no_se_mezclan", otros)
    if contexto.get("origenes"):
        raise _error("un_solo_origen", contexto["origenes"])
    return dominio

