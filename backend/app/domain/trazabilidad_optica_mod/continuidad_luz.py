"""Continuidad externa y trazado direccional de luz (left/right)."""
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
from app.domain.trazabilidad_optica_mod.diagrama_traza import (
    _trazar_puerto_interno,
    trazar_hilo,
)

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
