"""Endpoints de división (corte) y sangrado de cables en un nodo."""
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
    ACCION_ASIGNAR,
    ACCION_DIVIDIR,
    LADO_ENTRADA,
    LADO_SALIDA,
    LADO_AMBOS,
    lado_de_cable as _lado_de_cable,
    lado_guardado as _lado_guardado,
    decision_division_cable as _decision_division,
)
from app.api.ftth_logica_mod.comunes import (
    _nombre_elemento,
    _propiedades_tipo,
    _to_float,
    _to_int,
    exigir_elemento_y_cable_tenant,
)
from app.api.ftth_logica_mod.cables_hilos import (
    sincronizar_extremos_cable,
)
from app.api.ftth_logica_mod.dispositivos_nodo import (
    _ids_postes_de_cable,
    _nombre_cable,
    _nodo_para_conmutar,
    auto_materializar_cable,
)

router = APIRouter(prefix="/api", tags=["ftth-logica"])

# ── División de un cable en el poste de una caja ─────────────────────────────
class DivisionCreate(BaseModel):
    """
    Cuerpo OPCIONAL de la división (corte/sangrado) del cable en el poste de esta caja.

    · modo='corte' (por defecto) → el cable SIGUE: se empalman de paso TODAS las
      fibras (la mitad que llega se fusiona con la que continúa).
    · modo='sangrado'            → las fibras de `fibras` se PICAN (quedan abiertas
      para derivar) y las demás siguen de paso. `fibras` = [fibra_id, ...] del
      cable ORIGINAL, o None/'todas' para picarlas todas.
    · lado='entrada'|'salida'    → cuál de las dos mitades es la de ENTRADA en la
      fusión (`fibra_a`). Por defecto 'entrada'.
    """
    poste_id: Optional[int] = None
    modo: str = "corte"
    fibras: Any = None
    lado: Optional[str] = None


def _bandeja_para_empalmes(db: Session, caja, n_slots: int):
    """
    (bandeja, slot_inicial) con sitio REAL libre para `n_slots` empalmes nuevos.

    Reutiliza la primera bandeja cuya capacidad libre alcance; si ninguna cabe,
    crea una nueva (tipo 'empalme'). Así dos operaciones en la misma caja no
    pisan las mismas posiciones.
    """
    bandejas = (
        db.query(logica.FtthBandeja)
        .filter(logica.FtthBandeja.elemento_id == caja.id)
        .order_by(logica.FtthBandeja.bandeja_no)
        .all()
    )
    for b in bandejas:
        ocupados = (
            db.query(func.count(logica.FtthEmpalme.id))
            .filter(logica.FtthEmpalme.bandeja_id == b.id).scalar() or 0
        )
        if (b.slots or 0) - ocupados >= n_slots:
            return b, ocupados + 1
    ultimo = max([b.bandeja_no or 0 for b in bandejas], default=0)
    nueva = logica.FtthBandeja(
        proyecto_id=caja.proyecto_id, elemento_id=caja.id,
        bandeja_no=ultimo + 1, tipo="empalme",
        slots=max(int(n_slots), 12), etiqueta="Empalmes automáticos",
    )
    db.add(nueva)
    db.flush()
    return nueva, 1


def _ruta_del_cable(cable) -> List[Dict[str, Any]]:
    """Copia de `trazado_ruta` (pasos poste/punto) o [] si el cable no la tiene."""
    props = dict(cable.propiedades_instancia or {})
    ruta = props.get("trazado_ruta")
    if isinstance(ruta, list):
        return [dict(p) for p in ruta if isinstance(p, dict)]
    return []


def _con_extremo(ruta, nodo_id, coord_libre, al_inicio):
    """
    Garantiza que la ruta EMPIEZA (o TERMINA) en la punta lógica del cable: el nodo
    de su extremo si lo tiene, o su coordenada libre si la punta está sin nodo.
    Solo añade el paso que falte: nunca pisa una punta que ya esté puesta.
    """
    if not ruta:
        return ruta
    punta = ruta[0] if al_inicio else ruta[-1]
    nodo = logica._to_int(nodo_id)
    ya_puesta = bool(punta.get("punto")) or (nodo and logica._to_int(punta.get("poste")) == nodo)
    if ya_puesta:
        return ruta
    if nodo:
        paso = {"poste": nodo}
    elif coord_libre:
        paso = {"punto": list(coord_libre)}
    else:
        return ruta
    return [paso] + ruta if al_inicio else ruta + [paso]


@router.post(
    "/elementos/{elem_id}/cables/{cable_id}/dividir",
    summary="Dividir un cable en el poste de esta caja (dos cables A→B)",
    dependencies=[Depends(exigir_elemento_y_cable_tenant)],
)
def dividir_cable(
    elem_id: int,
    cable_id: int,
    payload: Optional[DivisionCreate] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """
    Parte el cable en DOS cables independientes, con el MISMO modelo de siempre
    (un extremo A y un extremo B, ambos nodos reales):

        · Cable 1: del extremo A original -> ESTA caja   (postes hasta el corte)
        · Cable 2: de ESTA caja           -> extremo B original (postes desde el corte)

    El cable original se borra. NO queda ningún estado «de paso»: la continuidad,
    si el usuario la necesita, se declara con una FUSIÓN normal en el diagrama.

    Los dos cables se crean por el MISMO camino que cualquier cable nuevo
    (`logica.crear_elemento_en_db` -> `auto_materializar_cable`) y en UNA sola
    transacción: si algo falla, no queda el cable partido por la mitad.
    """
    from app.api.ftth_elementos import feature_from_elemento

    caja = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == elem_id).first()
    if not caja:
        raise HTTPException(404, f"El nodo #{elem_id} no existe.")
    cable = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == cable_id).first()
    if not cable or (cable.categoria or "").lower() != "cables":
        raise HTTPException(404, f"El cable #{cable_id} no existe (o no es un cable).")

    poste_id = logica._to_int((payload.poste_id if payload else None) or caja.poste_ref_id)
    if not poste_id:
        raise HTTPException(
            400, "Esta caja no está sobre un poste: no hay dónde dividir el cable."
        )

    ids = _ids_postes_de_cable(db, cable)
    accion, extremo = _decision_division(cable, elem_id, poste_id, ids)
    if accion == ACCION_ASIGNAR:
        raise HTTPException(
            400,
            f"El poste #{poste_id} es el extremo {extremo} del cable #{cable_id}: ese "
            f"extremo se ASIGNA a la caja, no se divide. Ancla el extremo {extremo}.",
        )
    if accion != ACCION_DIVIDIR:
        raise HTTPException(
            400,
            f"No se puede dividir aquí: el poste #{poste_id} no forma parte de la ruta "
            f"del cable #{cable_id}, o esta caja ya es uno de sus extremos.",
        )

    pos = ids.index(poste_id)
    props = dict(cable.propiedades_instancia or {})
    coords = logica._coords_normalizadas(cable.coords_json)

    # ── Corte / sangrado (F4): qué fibras se pican y qué mitad es la de ENTRADA ──
    modo = str((payload.modo if payload else None) or "corte").strip().lower()
    if modo not in ("corte", "sangrado"):
        modo = "corte"
    lado = str((payload.lado if payload else None) or "").strip().lower()
    if lado not in (LADO_ENTRADA, LADO_SALIDA):
        lado = LADO_ENTRADA

    # Hilos del cable ORIGINAL -> su nº global: el pareo de la fusión va por número
    # (el hilo i de un tramo con el hilo i del otro).
    global_por_fibra = {
        f.id: f.hilo_global_no
        for f in db.query(logica.FtthCableFibra)
        .filter(logica.FtthCableFibra.elemento_id == cable.id).all()
    }
    crudo = payload.fibras if payload else None
    picar_global: set = set()
    if modo == "sangrado":
        if crudo is None or (isinstance(crudo, str) and crudo.strip().lower() in ("todas", "all")):
            picar_global = {g for g in global_por_fibra.values() if g}     # sangrado total
        else:
            lista = crudo if isinstance(crudo, list) \
                else str(crudo).replace(";", ",").split(",")
            picar_global = {
                global_por_fibra.get(logica._to_int(x))
                for x in lista if logica._to_int(x) in global_por_fibra
            }
            picar_global.discard(None)

    # ── Ruta paso a paso, cortada en el poste (el poste queda en LOS DOS cables) ──
    ruta = _ruta_del_cable(cable)
    ruta1: List[Dict[str, Any]] = []
    ruta2: List[Dict[str, Any]] = []
    if ruta:
        pasos_poste = [i for i, p in enumerate(ruta)
                       if logica._to_int(p.get("poste")) == poste_id]
        k = pasos_poste[pos] if pos < len(pasos_poste) else (pasos_poste[0] if pasos_poste else -1)
        if k >= 0:
            ruta1 = ruta[:k + 1]
            ruta2 = ruta[k:]
    if not ruta1:
        # Cable viejo, sin ruta paso a paso: se arma desde los postes (en orden)
        ruta1 = [{"poste": p} for p in ids[:pos + 1]]
        ruta2 = [{"poste": p} for p in ids[pos:]]
    ruta1 = _con_extremo(ruta1, cable.extremo_A_id, coords[0] if coords else None, al_inicio=True)
    ruta2 = _con_extremo(ruta2, cable.extremo_B_id, coords[-1] if coords else None, al_inicio=False)

    # ── Los dos cables nuevos ────────────────────────────────────────────────
    # Se copian los datos de instancia que no son de ruta ni de extremo (nombre,
    # reserva suelta, estructura...); cada cable 1 y 2 recibe los suyos.
    CLAVES_PROPIAS = {
        "trazado_ruta", "postes_intermedios", "extremo_A_id", "extremo_B_id",
        "reserva_A_m", "reserva_B_m", "numero",
        # El LADO (entrada/salida) es por PUNTA: cada cable nuevo recibe el suyo.
        "lado_A", "lado_B",
    }
    comunes = {k: v for k, v in props.items() if k not in CLAVES_PROPIAS}

    inst1 = dict(comunes)
    inst1.update({
        "extremo_A_id": cable.extremo_A_id,          # conserva la punta A original
        "extremo_B_id": elem_id,                     # termina en ESTA caja
        "reserva_A_m": cable.reserva_A_m or 0,
        "reserva_B_m": 0,
        "postes_intermedios": ids[:pos + 1],         # ... y el poste del corte
        "trazado_ruta": ruta1,
    })
    if logica._to_int(props.get("numero")):
        inst1["numero"] = props["numero"]             # conserva el número visible

    inst2 = dict(comunes)
    inst2.update({
        "extremo_A_id": elem_id,                      # sale de ESTA caja
        "extremo_B_id": cable.extremo_B_id,           # conserva la punta B original
        "reserva_A_m": 0,
        "reserva_B_m": cable.reserva_B_m or 0,
        "postes_intermedios": ids[pos:],              # el poste del corte ...
        "trazado_ruta": ruta2,
    })

    # ── Lado (entrada/salida) de la punta que queda en la caja ────────────────
    # El tramo 1 LLEGA por su punta B; el tramo 2 SALE por su punta A. El lado
    # elegido decide cuál es ENTRADA y el otro tramo recibe el contrario. Las
    # puntas que NO están en la caja conservan el lado que ya tenían.
    lado_opuesto = LADO_SALIDA if lado == LADO_ENTRADA else LADO_ENTRADA
    if str(props.get("lado_A") or "").lower() in (LADO_ENTRADA, LADO_SALIDA):
        inst1["lado_A"] = str(props["lado_A"]).lower()
    inst1["lado_B"] = lado
    if str(props.get("lado_B") or "").lower() in (LADO_ENTRADA, LADO_SALIDA):
        inst2["lado_B"] = str(props["lado_B"]).lower()
    inst2["lado_A"] = lado_opuesto

    empalmes_ids: List[int] = []
    try:
        cable1 = logica.crear_elemento_en_db(
            db, proyecto_id=cable.proyecto_id, tipo_id=cable.tipo_id, categoria="cables",
            coords_json=cable.coords_json, propiedades_instancia=inst1, commit=False,
        )
        id1 = cable1.id
        cable2 = logica.crear_elemento_en_db(
            db, proyecto_id=cable.proyecto_id, tipo_id=cable.tipo_id, categoria="cables",
            coords_json=cable.coords_json, propiedades_instancia=inst2, commit=False,
        )
        id2 = cable2.id

        # ── FUSIONES (F4): el corte/sangrado deja los EMPALMES en la caja ──────
        # El pareo va por número de hilo global: el hilo i del tramo 1 con el hilo
        # i del tramo 2. Corte → todos de paso; sangrado → los elegidos se PICAN
        # (quedan abiertos, sin hilo B) y el resto sigue de paso.
        db.flush()
        fils1 = {
            f.hilo_global_no: f
            for f in db.query(logica.FtthCableFibra)
            .filter(logica.FtthCableFibra.elemento_id == id1).all()
        }
        fils2 = {
            f.hilo_global_no: f
            for f in db.query(logica.FtthCableFibra)
            .filter(logica.FtthCableFibra.elemento_id == id2).all()
        }
        empalmes_creados = 0
        if fils1 and fils2:
            bandeja, slot = _bandeja_para_empalmes(db, caja, len(fils1))
            for g in sorted(fils1.keys()):
                f1, f2 = fils1.get(g), fils2.get(g)
                if not f1 or not f2:
                    continue
                if g in picar_global:
                    # SANGRADO: la fibra se PICÓ. Queda ABIERTA para derivar.
                    entra, otra = (f1, f2) if lado == LADO_ENTRADA else (f2, f1)
                    fila = logica.FtthEmpalme(
                        proyecto_id=caja.proyecto_id, nodo_id=elem_id,
                        bandeja_id=bandeja.id, slot=slot,
                        fibra_a_id=entra.id, fibra_b_id=None,
                        tipo="sangrado", etiqueta=f"picado {g}",
                    )
                    entra.estado = "reservado"
                    otra.estado = "libre"
                else:
                    # CORTE / PASO: la mitad que llega se FUSIONA con la que sigue.
                    entra, sale = (f1, f2) if lado == LADO_ENTRADA else (f2, f1)
                    fila = logica.FtthEmpalme(
                        proyecto_id=caja.proyecto_id, nodo_id=elem_id,
                        bandeja_id=bandeja.id, slot=slot,
                        fibra_a_id=entra.id, fibra_b_id=sale.id,
                        tipo="paso", etiqueta=f"paso {g}",
                    )
                    entra.estado = "empalmado"
                    sale.estado = "empalmado"
                db.add(fila)
                db.flush()
                empalmes_ids.append(fila.id)
                slot += 1
                empalmes_creados += 1

        # El original desaparece (con sus hijos: tubos, hilos y extremos)
        logica.borrar_hijos_del_elemento(db, cable.id)
        db.delete(cable)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:  # pragma: no cover - defensivo
        db.rollback()
        raise HTTPException(500, f"No se pudo dividir el cable #{cable_id}: {e}")

    def _resumen_de(cable_id_nuevo: int) -> Dict[str, Any]:
        c = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == cable_id_nuevo).first()
        tipo_c = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == c.tipo_id).first()
        hilos_n = (
            db.query(func.count(logica.FtthCableFibra.id))
            .filter(logica.FtthCableFibra.elemento_id == c.id)
            .scalar() or 0
        )
        return {
            "id": c.id,
            "numero": (c.propiedades_instancia or {}).get("numero"),
            "nombre": _nombre_cable(c, tipo_c),
            "extremo_A_id": c.extremo_A_id,
            "extremo_B_id": c.extremo_B_id,
            "postes_intermedios": (c.propiedades_instancia or {}).get("postes_intermedios"),
            "hilos": int(hilos_n),
            "feature": feature_from_elemento(c, tipo_c),
        }

    resumen1 = _resumen_de(id1)
    resumen2 = _resumen_de(id2)
    # Los empalmes QUE HA CREADO esta operación (no los que ya hubiera en la caja)
    empalmes_dto = [
        {
            "id": e.id, "slot": e.slot, "tipo": e.tipo,
            "fibra_a_id": e.fibra_a_id, "fibra_b_id": e.fibra_b_id,
        }
        for e in db.query(logica.FtthEmpalme)
        .filter(logica.FtthEmpalme.id.in_(empalmes_ids))
        .order_by(logica.FtthEmpalme.slot).all()
    ] if empalmes_ids else []
    print(f"[division] cable #{cable_id} partido en el poste #{poste_id} (caja #{elem_id}): "
          f"cable1=#{id1} ({resumen1['hilos']} hilos) · cable2=#{id2} ({resumen2['hilos']} hilos) "
          f"· modo={modo} lado={lado} picadas={sorted(picar_global)} empalmes={len(empalmes_dto)}",
          flush=True)
    return {
        "status": "ok",
        "cable_original_id": cable_id,
        "caja_id": elem_id,
        "poste_id": poste_id,
        "modo": modo,
        "lado": lado,
        "fibras_picadas": sorted(picar_global),
        "empalmes": empalmes_dto,
        "cables": [resumen1, resumen2],
    }


class SangradoCreate(BaseModel):
    poste_id: Optional[int] = None


@router.post(
    "/elementos/{elem_id}/cables/{cable_id}/sangrar",
    summary="Sangrado de un cable pasante (acceso en mitad de tramo)",
    dependencies=[Depends(exigir_elemento_y_cable_tenant)],
)
def sangrar_cable(
    elem_id: int,
    cable_id: int,
    payload: Optional[SangradoCreate] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)
    cable = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == cable_id).first()
    if not cable or (cable.categoria or "").lower() != "cables":
        raise HTTPException(404, f"El cable #{cable_id} no existe (o no es de categoría cables).")

    poste_id = logica._to_int((payload.poste_id if payload else None) or caja.poste_ref_id)
    if not poste_id:
        raise HTTPException(400, "Esta caja no está sobre un poste: no se puede sangrar el cable.")

    ids = _ids_postes_de_cable(db, cable)
    accion, extremo = _decision_division(cable, elem_id, poste_id, ids)
    if accion != ACCION_DIVIDIR:
        raise HTTPException(
            400,
            f"No se puede sangrar aquí: el poste #{poste_id} no es un punto intermedio del cable #{cable_id} (o la caja ya es uno de sus extremos).",
        )

    # Validar si ya está sangrado en esta caja
    props_caja = dict(caja.propiedades_instancia or {})
    cables_sangrados = list(props_caja.get("cables_sangrados") or [])
    if cable.id in cables_sangrados:
        raise HTTPException(400, f"El cable #{cable_id} ya fue sangrado en este nodo #{elem_id}.")

    # Validar si ya existen empalmes en este nodo para hilos de este cable
    hilos_cable_ids = [
        f.id for f in db.query(logica.FtthCableFibra.id)
        .filter(logica.FtthCableFibra.elemento_id == cable.id).all()
    ]
    if hilos_cable_ids:
        emp_existente = db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elem_id,
            or_(
                logica.FtthEmpalme.fibra_a_id.in_(hilos_cable_ids),
                logica.FtthEmpalme.fibra_b_id.in_(hilos_cable_ids)
            )
        ).first()
        if emp_existente:
            raise HTTPException(400, f"El cable #{cable_id} ya tiene empalmes registrados en este nodo (id #{emp_existente.id}).")

    # Registrar sangrado en propiedades de caja y cable
    if cable.id not in cables_sangrados:
        cables_sangrados.append(cable.id)
    props_caja["cables_sangrados"] = cables_sangrados
    caja.propiedades_instancia = props_caja

    props_cable = dict(cable.propiedades_instancia or {})
    cajas_sangrado = list(props_cable.get("cajas_sangrado") or [])
    if elem_id not in cajas_sangrado:
        cajas_sangrado.append(elem_id)
    props_cable["cajas_sangrado"] = cajas_sangrado
    cable.propiedades_instancia = props_cable

    # Obtener todas las fibras del cable
    fibras = (
        db.query(logica.FtthCableFibra)
        .filter(logica.FtthCableFibra.elemento_id == cable.id)
        .order_by(logica.FtthCableFibra.hilo_global_no)
        .all()
    )
    if not fibras:
        raise HTTPException(400, f"El cable #{cable_id} no tiene fibras materializadas.")

    bandeja, slot_inicio = _bandeja_para_empalmes(db, caja, len(fibras))

    hilos_entrada = []
    hilos_salida = []

    for idx, f in enumerate(fibras):
        emp_paso = logica.FtthEmpalme(
            proyecto_id=caja.proyecto_id,
            nodo_id=elem_id,
            bandeja_id=bandeja.id,
            slot=slot_inicio + idx,
            fibra_a_id=f.id,
            extremo_a="entrada",
            fibra_b_id=f.id,
            extremo_b="salida",
            puerto_id=None,
            tipo="paso",
            etiqueta=f"Paso H{f.hilo_global_no}",
            propiedades={}
        )
        db.add(emp_paso)
        f.estado = "empalmado"

        dto_base = {
            "fibra_id": f.id,
            "cable_id": cable.id,
            "hilo_global_no": f.hilo_global_no,
            "hilo_no_en_tubo": f.hilo_no_en_tubo,
            "nombre": f"H{f.hilo_global_no}",
            "color": f.color,
            "color_hex": f.color_hex,
        }
        hilos_entrada.append({**dto_base, "extremo": "entrada", "lado": "entrada"})
        hilos_salida.append({**dto_base, "extremo": "salida", "lado": "salida"})

    db.commit()

    return {
        "status": "ok",
        "mensaje": f"Cable #{cable_id} sangrado en nodo #{elem_id}: {len(fibras)} empalmes de paso creados.",
        "cable_id": cable.id,
        "nodo_id": elem_id,
        "hilos_entrada": hilos_entrada,
        "hilos_salida": hilos_salida,
    }


