"""Construcción del DTO del diagrama de un nodo y cables divisibles."""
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
)
from app.api.ftth_logica_mod.cables_hilos import (
    _conteos_logicos,
    _materializar,
    _serializar_extremos,
    sincronizar_extremos_cable,
)


from app.api.ftth_logica_mod.bandejas_dispositivos import _nodo_para_conmutar

router = APIRouter(prefix="/api", tags=["ftth-logica"])

def _numero_desde_texto(valor: Any) -> Optional[int]:
    """'16 Puertos' -> 16 ; 16 -> 16 ; None -> None."""
    if valor is None:
        return None
    if isinstance(valor, (int, float)):
        return int(valor)
    digitos = "".join(c for c in str(valor) if c.isdigit())
    return int(digitos) if digitos else None


def _nombre_cable(cable, tipo_cable) -> str:
    return _nombre_elemento(cable, tipo_cable) if cable else "cable desconocido"


# ── División de un cable en el poste donde está una caja ─────────────────────
# Regla única, sin estados intermedios:
#   · El poste es INTERIOR a la ruta del cable          -> el cable se DIVIDE en dos.
#   · El poste es el EXTREMO del cable (el extremo A/B está sin nodo o apunta a
#     ESE mismo poste)                                   -> no hay nada que partir:
#     solo se le ASIGNA ese extremo a la caja.
# El índice del poste en `postes_intermedios` (que va EN ORDEN de recorrido) se
# usa para saber DÓNDE cortar, no para decidir: un cable trazado desde una caja
# puede tener su primer poste en la posición 0 y aun así ser interior.
ACCION_DIVIDIR = "dividir"
ACCION_ASIGNAR = "asignar_extremo"

# Lado del diagrama al que va un cable al agregarlo (lo decide el backend; el
# frontend solo pinta cada lado en su columna):
#   · ENTRADA (columna IZQUIERDA) = el tramo que LLEGA a la caja (su extremo B).
#   · SALIDA  (columna DERECHA)   = el tramo que SALE de la caja (su extremo A).
#   · Un cable que PASA (se divide) entra por los DOS lados: el trozo que llega
#     va a ENTRADA y el que sigue a SALIDA; por eso se ofrece en ambos botones.

def _ids_postes_de_cable(db: Session, cable) -> List[int]:
    """Ids de los postes de la ruta del cable, EN ORDEN de recorrido (o [])."""
    props = dict(cable.propiedades_instancia or {})
    ids = props.get("postes_intermedios")
    if isinstance(ids, list) and ids:
        limpios = [logica._to_int(i) for i in ids]
        return [i for i in limpios if i]
    # Cable viejo (trazado antes de que existiera la lista): se deduce de su
    # geometría, igual que ya hace el resto del sistema. Así «Dividir» también
    # funciona con cables antiguos.
    return logica.postes_de_la_geometria(db, cable.proyecto_id, cable.coords_json)


def _cables_divisibles(db: Session, elemento) -> List[Dict[str, Any]]:
    """
    Cables que pasan por el poste o nodo de esta caja/armario y qué se puede hacer con ellos:
    lo pinta el diagrama (botón «Dividir cable aquí» / «Anclar extremo a esta
    caja»). El frontend NO decide nada: solo muestra lo que diga el backend.
    """
    nodo_id = logica._to_int(elemento.id)
    poste_ref = logica._to_int(elemento.poste_ref_id)
    if not poste_ref and not nodo_id:
        return []
    tipos = {
        t.id: t for t in db.query(fisicos.FtthTipo)
        .filter(fisicos.FtthTipo.proyecto_id == elemento.proyecto_id).all()
    }
    cables = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == elemento.proyecto_id,
            fisicos.FtthElemento.categoria == "cables",
        )
        .order_by(fisicos.FtthElemento.id)
        .all()
    )
    salida: List[Dict[str, Any]] = []
    for cable in cables:
        ids = _ids_postes_de_cable(db, cable)
        punto_id = (
            poste_ref if (poste_ref and poste_ref in ids)
            else (nodo_id if (nodo_id and nodo_id in ids) else poste_ref)
        )
        accion, extremo = _decision_division(cable, elemento.id, punto_id, ids)
        if not accion:
            continue
        # Los hilos del cable: los necesita el selector de "SANGRADO" del diagrama
        # (elegir qué fibras se pican y cuáles siguen).
        tubos = {
            t.id: t.tubo_no
            for t in db.query(logica.FtthCableTubo)
            .filter(logica.FtthCableTubo.elemento_id == cable.id).all()
        }
        fibras = (
            db.query(logica.FtthCableFibra)
            .filter(logica.FtthCableFibra.elemento_id == cable.id)
            .order_by(logica.FtthCableFibra.hilo_global_no)
            .all()
        )
        salida.append({
            "cable_id": cable.id,
            "nombre": _nombre_cable(cable, tipos.get(cable.tipo_id)),
            "poste_id": punto_id,
            "posicion": ids.index(punto_id),     # 0-based, en orden de recorrido
            "total_postes": len(ids),
            "accion": accion,
            "acciones": [ACCION_DIVIDIR, "sangrar"] if accion == ACCION_DIVIDIR else [accion],
            "extremo": extremo,
            "lado": _lado_de_cable(accion, extremo),
            "fibras": [
                {
                    "id": f.id,
                    "global": f.hilo_global_no,
                    "nombre": f"T{tubos.get(f.tubo_id, 0):02d}-H{f.hilo_no_en_tubo:02d}",
                    "color": f.color,
                    "color_hex": f.color_hex,
                    "estado": f.estado,
                }
                for f in fibras
            ],
        })
    salida.sort(key=lambda x: (x["posicion"], x["cable_id"]))
    return salida


def _precargar_cables(db: Session, cables) -> Dict[str, Any]:
    """Carga EN BLOQUE lo que el DTO necesita de los cables (sin N+1).

    Devuelve:
      tipos    -> {tipo_id: FtthTipo}
      fibras   -> {cable_id: [FtthCableFibra] ordenadas por hilo global}
      tubos    -> {tubo_id: FtthCableTubo}
      extremos -> {(fibra_id, 'A'|'B'): FtthFibraExtremo}

    Antes: 1 consulta de tipo por cable + 2 consultas POR HILO (tubo y extremo);
    con un cable de 96 hilos eran ~209 consultas. Ahora son 4 en total,
    independientemente del número de cables e hilos (ver MEDICION_NODO_ANTES /
    _DESPUES y prueba_nodo_snapshot.py).
    """
    ids = [cable.id for cable in cables]
    if not ids:
        return {"tipos": {}, "fibras": {}, "tubos": {}, "extremos": {}}

    tipos_ids = {cable.tipo_id for cable in cables if cable.tipo_id}
    tipos = {}
    if tipos_ids:
        tipos = {
            tipo.id: tipo
            for tipo in db.query(fisicos.FtthTipo)
            .filter(fisicos.FtthTipo.id.in_(tipos_ids))
            .all()
        }

    fibras_por_cable: Dict[int, List[Any]] = {}
    for fibra in (
        db.query(logica.FtthCableFibra)
        .filter(logica.FtthCableFibra.elemento_id.in_(ids))
        .order_by(logica.FtthCableFibra.elemento_id, logica.FtthCableFibra.hilo_global_no)
        .all()
    ):
        fibras_por_cable.setdefault(fibra.elemento_id, []).append(fibra)

    tubos = {
        tubo.id: tubo
        for tubo in db.query(logica.FtthCableTubo)
        .filter(logica.FtthCableTubo.elemento_id.in_(ids))
        .all()
    }

    extremos: Dict[Any, Any] = {}
    fibra_ids = [fibra.id for fibras in fibras_por_cable.values() for fibra in fibras]
    if fibra_ids:
        for extremo in (
            db.query(logica.FtthFibraExtremo)
            .filter(logica.FtthFibraExtremo.fibra_id.in_(fibra_ids))
            .all()
        ):
            extremos[(extremo.fibra_id, str(extremo.extremo or "").upper())] = extremo

    return {"tipos": tipos, "fibras": fibras_por_cable, "tubos": tubos, "extremos": extremos}


@router.get(
    "/elementos/{elem_id}/nodo",
    summary="DTO del diagrama de un nodo (bandejas, dispositivos, puertos, hilos)",
    dependencies=[Depends(exigir_elemento_tenant)],
)
def obtener_nodo(elem_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    elemento = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == elem_id).first()
    if not elemento:
        raise HTTPException(404, f"El elemento #{elem_id} no existe.")

    categoria = (elemento.categoria or "").lower()
    tipo = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == elemento.tipo_id).first()
    props = _propiedades_tipo(tipo)
    advertencias: List[str] = []

    if categoria in CATEGORIAS_SIN_CONMUTAR:
        advertencias.append(
            f"«{categoria}» no conmuta hilos: no puede alojar bandejas, splitters ni empalmes. "
            "Solo sostiene o encauza."
        )

    bandejas_db = (
        db.query(logica.FtthBandeja)
        .filter(logica.FtthBandeja.elemento_id == elem_id)
        .order_by(logica.FtthBandeja.bandeja_no)
        .all()
    )
    dispositivos_db = (
        db.query(logica.FtthDispositivo)
        .filter(logica.FtthDispositivo.elemento_id == elem_id)
        .order_by(logica.FtthDispositivo.id)
        .all()
    )
    puertos_db = (
        db.query(logica.FtthPuerto)
        .filter(logica.FtthPuerto.elemento_id == elem_id)
        .order_by(logica.FtthPuerto.dispositivo_id, logica.FtthPuerto.direccion, logica.FtthPuerto.puerto_no)
        .all()
    )
    # Orden guardado del lienzo (el que el usuario dejo con el disquete).
    posiciones = {
        p.dispositivo_id: {"x": p.x, "y": p.y}
        for p in db.query(logica.FtthDiagramaPosicion)
        .filter(logica.FtthDiagramaPosicion.elemento_id == elem_id)
        .all()
    }

    # ── Hilos de cables conectados a este nodo (extremo A o B) ───────────
    # Si este nodo está montado sobre un poste (poste_ref_id), los cables anclados
    # a ese poste también se consideran terminales aquí si no están anclados a otra caja del poste.
    poste_ref_id = logica._to_int(elemento.poste_ref_id)
    filtro_extremos = [
        fisicos.FtthElemento.extremo_A_id == elem_id,
        fisicos.FtthElemento.extremo_B_id == elem_id,
    ]
    if poste_ref_id:
        filtro_extremos.extend([
            fisicos.FtthElemento.extremo_A_id == poste_ref_id,
            fisicos.FtthElemento.extremo_B_id == poste_ref_id,
        ])

    cables_relacionados = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == elemento.proyecto_id,
            fisicos.FtthElemento.categoria == "cables",
            or_(*filtro_extremos)
        )
        .order_by(fisicos.FtthElemento.id)
        .all()
    )

    hilos: List[Dict[str, Any]] = []

    # Precargar catálogo de etiquetas del proyecto para enriquecer colores
    etiquetas_db = (
        db.query(fisicos.FtthEtiqueta)
        .filter(fisicos.FtthEtiqueta.proyecto_id == (elemento.proyecto_id or 1))
        .all()
    )
    etiquetas_catalogo = [
        {"id": e.id, "nombre": e.nombre, "color": e.color or "#0284c7", "grupo": e.grupo}
        for e in etiquetas_db
    ]
    etiquetas_map = {e.nombre.strip().lower(): (e.color or "#0284c7") for e in etiquetas_db}

    # Una sola precarga para todos los cables anclados (4 consultas fijas).
    precarga = _precargar_cables(db, cables_relacionados)

    for cable in cables_relacionados:
        tipo_cable = precarga["tipos"].get(cable.tipo_id)
        props_cable = dict(getattr(tipo_cable, "propiedades", None) or {})
        props_inst = dict(cable.propiedades_instancia or {})
        letra_extremo = "A" if (cable.extremo_A_id == elem_id or (poste_ref_id and cable.extremo_A_id == poste_ref_id)) else "B"

        fibras_cable = precarga["fibras"].get(cable.id, [])

        for fibra in fibras_cable:
            tubo = precarga["tubos"].get(fibra.tubo_id)
            numero_tubo = tubo.tubo_no if tubo else 0

            ext_fila = precarga["extremos"].get((fibra.id, letra_extremo))

            hilos.append({
                "fibra_id": fibra.id,
                "extremo": letra_extremo,
                # Lado del diagrama: el ELEGIDO por el usuario para ese extremo y, si
                # no lo ha elegido, el de siempre (B→entrada, A→salida). El lienzo
                # solo pinta cada lado en su columna.
                "lado": _lado_guardado(props_inst, letra_extremo),
                "extremo_id": ext_fila.id if ext_fila else None,
                "holgura_m": ext_fila.holgura_m if ext_fila else None,
                "cable_id": fibra.elemento_id,
                "cable": _nombre_cable(cable, tipo_cable),
                "cable_tipo": {
                    "id": getattr(tipo_cable, "id", None),
                    "nombre": getattr(tipo_cable, "nombre_id", None),
                    "plantilla_visual": props_cable.get("plantilla_visual"),
                    "estructura": props_cable.get("estructura") or props_inst.get("estructura"),
                    "fibras": props_cable.get("fibras") or props_inst.get("fibras"),
                    "looses": props_cable.get("looses") or props_inst.get("looses"),
                    "fibrasLoose": props_cable.get("fibrasLoose") or props_inst.get("fibrasLoose"),
                    "extremo_A_id": cable.extremo_A_id,
                    "extremo_B_id": cable.extremo_B_id,
                    "reserva_A_m": cable.reserva_A_m or 0,
                    "reserva_B_m": cable.reserva_B_m or 0,
                    "etiquetas": props_inst.get("etiquetas") or ([props_inst.get("etiqueta")] if props_inst.get("etiqueta") else []),
                    "etiqueta": props_inst.get("etiqueta") or (props_inst.get("etiquetas")[0] if props_inst.get("etiquetas") else ""),
                    "etiquetas_colores": {
                        t: (props_inst.get("etiquetas_colores") or {}).get(t) or etiquetas_map.get(str(t).strip().lower(), "#0284c7")
                        for t in (props_inst.get("etiquetas") or ([props_inst.get("etiqueta")] if props_inst.get("etiqueta") else []))
                    },
                },
                "tubo_no": tubo.tubo_no if tubo else None,
                "hilo_no_en_tubo": fibra.hilo_no_en_tubo,
                "hilo_global_no": fibra.hilo_global_no,
                "nombre": f"T{numero_tubo:02d}-H{fibra.hilo_no_en_tubo:02d}",
                "color": fibra.color,
                "color_hex": fibra.color_hex,
                "estado": fibra.estado,
                "perfil": fibra.perfil,
                "empalme": None,
            })

    # ── Cables sangrados en este nodo (pasan continuamente sin anclar A/B) ──
    props_nodo = dict(elemento.propiedades_instancia or {})
    cables_sangrados_ids = set(props_nodo.get("cables_sangrados") or [])
    empalmes_este_nodo = (
        db.query(logica.FtthEmpalme)
        .filter(logica.FtthEmpalme.nodo_id == elem_id)
        .all()
    )
    cables_anclados_ids = {c.id for c in cables_relacionados}
    for emp in empalmes_este_nodo:
        for fid in (emp.fibra_a_id, emp.fibra_b_id):
            if fid:
                f_obj = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fid).first()
                if f_obj and f_obj.elemento_id:
                    c_obj = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == f_obj.elemento_id).first()
                    if c_obj and c_obj.id not in cables_anclados_ids and c_obj.extremo_A_id != elem_id and c_obj.extremo_B_id != elem_id:
                        cables_sangrados_ids.add(c_obj.id)

    cables_sangrados = []
    if cables_sangrados_ids:
        cables_sangrados = (
            db.query(fisicos.FtthElemento)
            .filter(fisicos.FtthElemento.id.in_(sorted(cables_sangrados_ids)))
            .all()
        )
    precarga_sangrados = _precargar_cables(db, cables_sangrados)

    for cable in sorted(cables_sangrados, key=lambda fila: fila.id):
        tipo_cable = precarga_sangrados["tipos"].get(cable.tipo_id)
        props_cable = dict(getattr(tipo_cable, "propiedades", None) or {})
        props_inst = dict(cable.propiedades_instancia or {})

        fibras_cable = precarga_sangrados["fibras"].get(cable.id, [])

        for fibra in fibras_cable:
            tubo = precarga_sangrados["tubos"].get(fibra.tubo_id)
            numero_tubo = tubo.tubo_no if tubo else 0

            dto_comun = {
                "fibra_id": fibra.id,
                "cable_id": fibra.elemento_id,
                "cable": _nombre_cable(cable, tipo_cable),
                "cable_tipo": {
                    "id": getattr(tipo_cable, "id", None),
                    "nombre": getattr(tipo_cable, "nombre_id", None),
                    "plantilla_visual": props_cable.get("plantilla_visual"),
                    "estructura": props_cable.get("estructura") or props_inst.get("estructura"),
                    "fibras": props_cable.get("fibras") or props_inst.get("fibras"),
                    "looses": props_cable.get("looses") or props_inst.get("looses"),
                    "fibrasLoose": props_cable.get("fibrasLoose") or props_inst.get("fibrasLoose"),
                    "extremo_A_id": cable.extremo_A_id,
                    "extremo_B_id": cable.extremo_B_id,
                    "reserva_A_m": cable.reserva_A_m or 0,
                    "reserva_B_m": cable.reserva_B_m or 0,
                    "etiquetas": props_inst.get("etiquetas") or ([props_inst.get("etiqueta")] if props_inst.get("etiqueta") else []),
                    "etiqueta": props_inst.get("etiqueta") or (props_inst.get("etiquetas")[0] if props_inst.get("etiquetas") else ""),
                    "etiquetas_colores": {
                        t: (props_inst.get("etiquetas_colores") or {}).get(t) or etiquetas_map.get(str(t).strip().lower(), "#0284c7")
                        for t in (props_inst.get("etiquetas") or ([props_inst.get("etiqueta")] if props_inst.get("etiqueta") else []))
                    },
                },
                "tubo_no": tubo.tubo_no if tubo else None,
                "hilo_no_en_tubo": fibra.hilo_no_en_tubo,
                "hilo_global_no": fibra.hilo_global_no,
                "nombre": f"T{numero_tubo:02d}-H{fibra.hilo_no_en_tubo:02d}",
                "color": fibra.color,
                "color_hex": fibra.color_hex,
                "estado": fibra.estado,
                "perfil": fibra.perfil,
                "empalme": None,
            }

            hilos.append({
                **dto_comun,
                "extremo": "entrada",
                "lado": "entrada",
                "extremo_id": None,
                "holgura_m": None,
            })
            hilos.append({
                **dto_comun,
                "extremo": "salida",
                "lado": "salida",
                "extremo_id": None,
                "holgura_m": None,
            })

    # ── Empalmes (F4): las fusiones registradas DENTRO de este nodo ───────────
    # El diagrama las pinta en el slot de su bandeja y marca cada hilo con la suya.
    nombre_por_fibra = {h["fibra_id"]: h["nombre"] for h in hilos}
    empalmes_db = (
        db.query(logica.FtthEmpalme)
        .filter(logica.FtthEmpalme.nodo_id == elem_id)
        .order_by(logica.FtthEmpalme.slot, logica.FtthEmpalme.id)
        .all()
    )
    empalmes_dto: List[Dict[str, Any]] = []
    empalme_por_extremo: Dict[tuple, Dict[str, Any]] = {}
    empalme_por_fibra: Dict[int, Dict[str, Any]] = {}
    for emp in empalmes_db:
        props_emp = dict(getattr(emp, "propiedades", None) or {})
        ext_a = getattr(emp, "extremo_a", None) or "entrada"
        ext_b = getattr(emp, "extremo_b", None) or "salida"
        info_emp = {
            "empalme_id": emp.id,
            "slot": emp.slot,
            "tipo": emp.tipo,
        }
        puerto_origen = props_emp.get("puerto_origen_id") or (-emp.fibra_a_id if (emp.fibra_a_id and emp.fibra_a_id < 0) else None)
        empalmes_dto.append({
            "id": emp.id,
            "bandeja_id": emp.bandeja_id,
            "slot": emp.slot,
            "tipo": emp.tipo,
            "fibra_a_id": emp.fibra_a_id if (emp.fibra_a_id and emp.fibra_a_id > 0) else None,
            "fibra_b_id": emp.fibra_b_id,
            "extremo_a": ext_a,
            "extremo_b": ext_b,
            "puerto_id": getattr(emp, "puerto_id", None),
            "puerto_origen_id": puerto_origen,
            "hilo_a": {"fibra_id": emp.fibra_a_id, "nombre": nombre_por_fibra.get(emp.fibra_a_id)} if (emp.fibra_a_id and emp.fibra_a_id > 0) else None,
            "hilo_b": ({"fibra_id": emp.fibra_b_id, "nombre": nombre_por_fibra.get(emp.fibra_b_id)}
                       if emp.fibra_b_id else None),
            "waypoints": props_emp.get("waypoints") or [],
            "atenuacion_db": props_emp.get("atenuacion_db"),
            "etiqueta": emp.etiqueta,
            "propiedades": props_emp,
        })
        if emp.fibra_a_id:
            empalme_por_extremo[(emp.fibra_a_id, ext_a)] = info_emp
            empalme_por_fibra[emp.fibra_a_id] = info_emp
        if emp.fibra_b_id:
            empalme_por_extremo[(emp.fibra_b_id, ext_b)] = info_emp
            empalme_por_fibra[emp.fibra_b_id] = info_emp

    for h in hilos:
        h["empalme"] = (
            empalme_por_extremo.get((h["fibra_id"], h["extremo"]))
            or empalme_por_extremo.get((h["fibra_id"], h["lado"]))
            or empalme_por_fibra.get(h["fibra_id"])
        )

    # ── Advertencias útiles (la UI no calcula reglas de negocio) ───────────
    puertos_libres = sum(1 for p in puertos_db if p.estado == "libre")
    out_libres = sum(1 for p in puertos_db if p.estado == "libre" and p.direccion == "OUT")
    sin_empalme = sum(1 for h in hilos if not h.get("empalme"))
    if hilos and not bandejas_db:
        advertencias.append(
            f"{len(hilos)} hilo(s) terminan en este nodo pero no hay bandejas creadas para poder empalmarlos."
        )
    if sin_empalme:
        advertencias.append(
            f"{sin_empalme} hilo(s) anclados aquí aún sin empalme registrado (la fusión se declara en la fase de empalmes)."
        )
    if out_libres:
        advertencias.append(f"{out_libres} puerto(s) OUT libres disponibles para clientes.")

    capacidad = _numero_desde_texto(props.get("capacidad_puertos")) or _numero_desde_texto(props.get("puertos"))
    if capacidad and len(puertos_db) > capacidad:
        advertencias.append(
            f"El nodo declara capacidad para {capacidad} puerto(s) pero se han instalado {len(puertos_db)}."
        )

    return _dto_nodo(elemento, tipo, props, categoria, capacidad, bandejas_db, dispositivos_db,
                     puertos_db, hilos, puertos_libres, advertencias, posiciones=posiciones,
                     cables_divisibles=_cables_divisibles(db, elemento),
                     empalmes=empalmes_dto, db=db)


def _posicion_diagrama(
    posiciones: Optional[Dict[int, Dict[str, Any]]], dispositivo_id: int
) -> Dict[str, Optional[float]]:
    """x/y guardados del aparato; None mientras el diagrama no se haya guardado."""
    p = (posiciones or {}).get(dispositivo_id) or {}
    return {"x": p.get("x"), "y": p.get("y")}


def _dto_nodo(elemento, tipo, props, categoria, capacidad, bandejas_db, dispositivos_db,
              puertos_db, hilos, puertos_libres, advertencias,
              posiciones: Optional[Dict[int, Dict[str, Any]]] = None,
              cables_divisibles: Optional[List[Dict[str, Any]]] = None,
              empalmes: Optional[List[Dict[str, Any]]] = None,
              db: Optional[Session] = None) -> Dict[str, Any]:
    """Construye el DTO auto-contenido que pinta el diagrama del nodo."""
    empalmes = empalmes or []
    por_bandeja: Dict[Any, List[Dict[str, Any]]] = {}
    for e in empalmes:
        por_bandeja.setdefault(e.get("bandeja_id"), []).append(e)

    etiquetas_map: Dict[str, str] = {}
    etiquetas_catalogo: List[Dict[str, Any]] = []
    if db is not None:
        try:
            pid = elemento.proyecto_id or 1
            etiquetas_db = db.query(fisicos.FtthEtiqueta).filter(fisicos.FtthEtiqueta.proyecto_id == pid).all()
            etiquetas_catalogo = [
                {"id": e.id, "nombre": e.nombre, "color": e.color or "#0284c7", "grupo": e.grupo}
                for e in etiquetas_db
            ]
            etiquetas_map = {e.nombre.strip().lower(): (e.color or "#0284c7") for e in etiquetas_db}
        except Exception:
            pass

    tipos_disp_ids = {d.tipo_id for d in dispositivos_db if d.tipo_id}
    tipos_disp_map = {}
    if db is not None and tipos_disp_ids:
        tipos_disp_map = {
            t.id: t
            for t in db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id.in_(tipos_disp_ids)).all()
        }

    dispositivos_lista = []
    for d in dispositivos_db:
        t_disp = tipos_disp_map.get(d.tipo_id)
        p_disp = dict(getattr(t_disp, "propiedades", None) or {})
        props_inst = dict(getattr(d, "propiedades", None) or {})
        if "cliente" in props_inst and props_inst["cliente"] is not None:
            es_ac = bool(props_inst["cliente"])
        elif "clase" in props_inst and props_inst["clase"]:
            es_ac = str(props_inst["clase"]).strip().upper() == "AC"
        else:
            es_ac = str(p_disp.get("clase") or "").strip().upper() == "AC" or bool(p_disp.get("cliente"))

        implantado_val = bool(props_inst.get("implantado", True))
        creado_str = d.creado_en.isoformat() if getattr(d, "creado_en", None) and hasattr(d.creado_en, "isoformat") else (str(d.creado_en) if getattr(d, "creado_en", None) else None)
        actualizado_str = d.actualizado_en.isoformat() if getattr(d, "actualizado_en", None) and hasattr(d.actualizado_en, "isoformat") else (str(d.actualizado_en) if getattr(d, "actualizado_en", None) else creado_str)

        etiquetas_val = props_inst.get("etiquetas") or []
        etiqueta_val = props_inst.get("etiqueta") or (etiquetas_val[0] if etiquetas_val else "")
        disp_colores = {
            t: (props_inst.get("etiquetas_colores") or {}).get(t) or etiquetas_map.get(str(t).strip().lower(), "#0284c7")
            for t in etiquetas_val
        }

        dispositivos_lista.append({
            "id": d.id,
            "tipo": d.tipo,
            "tipo_id": d.tipo_id,
            "tipo_nombre": getattr(t_disp, "nombre_id", None),
            "propiedades_tipo": p_disp,
            "propiedades": props_inst,
            "etiqueta": etiqueta_val,
            "etiquetas": etiquetas_val,
            "etiquetas_colores": disp_colores,
            "clase": "AC" if es_ac else "AF",
            "cliente": bool(es_ac),
            "implantado": implantado_val,
            "observaciones": getattr(d, "observaciones", None) or "",
            "creado_en": creado_str,
            "actualizado_en": actualizado_str,
            "division": d.division,
            "serie": d.serie,
            "puertos_in": d.puertos_in,
            "puertos_out": d.puertos_out,
            "atenuacion_db": d.atenuacion_db,
            "bandeja_id": d.bandeja_id,
            "estado": d.estado,
            # Orden del lienzo (None = aún sin mover: el frontend lo rejilla solo)
            **_posicion_diagrama(posiciones, d.id),
        })

    puertos_lista = []
    for p in puertos_db:
        p_props = dict(getattr(p, "propiedades", None) or {})
        puertos_lista.append({
            "id": p.id,
            "dispositivo_id": p.dispositivo_id,
            "direccion": p.direccion,
            "puerto_no": p.puerto_no,
            "etiqueta": getattr(p, "etiqueta", None) or f"{p.direccion}-{p.puerto_no}",
            "tipo_conector": p.tipo_conector,
            "estado": p.estado,
            "cliente": None,
            "propiedades": p_props,
            "potencia_instalacion": p_props.get("potencia_instalacion"),
            "potencia_actual": p_props.get("potencia_actual"),
            "bloqueado": bool(p_props.get("bloqueado", False)),
            "etiquetas": p_props.get("etiquetas") or "",
            "observacion": p_props.get("observacion") or "",
            "atenuacion_db": p_props.get("atenuacion_db"),
        })

    if db is not None:
        try:
            enriquecer_diagrama_con_trazabilidad(
                elemento.id, hilos, dispositivos_lista, puertos_lista, empalmes, db
            )
        except Exception as err:
            print(f"[trazabilidad_optica] advertencia al calcular traza de #{elemento.id}: {err}")

    return {
        "nodo": {
            "box_id": elemento.id,
            "categoria": elemento.categoria,
            "tipo_nombre": getattr(tipo, "nombre_id", None) or "Sin plantilla",
            "plantilla_existe": tipo is not None,
            "lat": elemento.lat,
            "lon": elemento.lon,
            "poste_ref_id": elemento.poste_ref_id,
            "capacidad_puertos": capacidad,
            "estado": estados.leer_estado(elemento.categoria, elemento.propiedades_instancia)["estado_label"],
            **estados.campos_feature(elemento.categoria, elemento.propiedades_instancia),
            "color": getattr(tipo, "color_mapa", None) or "#3388ff",
            "conmuta_hilos": categoria not in CATEGORIAS_SIN_CONMUTAR,
            "propiedades_tipo": props,
            "propiedades_instancia": elemento.propiedades_instancia or {},
        },
        "bandejas": [
            {
                "id": b.id,
                "bandeja_no": b.bandeja_no,
                "tipo": b.tipo,
                "slots": b.slots,
                "etiqueta": b.etiqueta,
                "ocupados": len(por_bandeja.get(b.id, [])),
                "empalmes": por_bandeja.get(b.id, []),
            }
            for b in bandejas_db
        ],
        "dispositivos": dispositivos_lista,
        "puertos": puertos_lista,
        "empalmes": empalmes,
        "hilos": hilos,
        "hilos_que_terminan": hilos,
        # Qué cables PASAN por el poste de esta caja y qué se puede hacer con ellos
        # (dividir en este punto, o asignarle el extremo que le falta). El diagrama
        # solo pinta botones a partir de esto.
        "cables_divisibles": cables_divisibles or [],
        # Cuántos cables tiene el proyecto en total. Sirve para distinguir
        # "no hay cables en el proyecto" de "ninguno pasa por este poste".
        "cables_proyecto_total": int(
            db.query(func.count(fisicos.FtthElemento.id)).filter(
                fisicos.FtthElemento.proyecto_id == elemento.proyecto_id,
                fisicos.FtthElemento.categoria == "cables",
            ).scalar() or 0
        ) if db is not None else 0,
        "etiquetas_catalogo": etiquetas_catalogo if 'etiquetas_catalogo' in locals() else [],
        "resumen": {
            "bandejas": len(bandejas_db),
            "slots_totales": sum((b.slots or 0) for b in bandejas_db),
            "slots_ocupados": len(empalmes),
            "dispositivos": len(dispositivos_db),
            "puertos": len(puertos_db),
            "puertos_libres": puertos_libres,
            "hilos_anclados": len(hilos),
            "empalmes": len(empalmes),
        },
        "advertencias": advertencias,
    }




# ── Orden del lienzo del diagrama ───────────────────────────────────────────
# El usuario arrastra los aparatos (splitters, adaptadores...) para acomodarlos
# y el disquete guarda ese orden; al reabrir el nodo se encuentra igual.
# Es presentacion pura: no toca bandejas, puertos, hilos ni el mapa.


