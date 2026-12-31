"""Endpoints y helpers de cables, tubos, hilos y extremos."""
import math
from typing import Any, Dict, List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, or_, and_
from sqlalchemy.orm import Session

import app.models.ftth_models as fisicos
import app.models.ftth_logica as logica
import app.models.spatial as spatial
from app.auth import usuario_actual
from app.database import get_db
from app.tenant import elemento_del_tenant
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
    CATEGORIAS_CON_HILOS,
    ETIQUETA_SIN_BUFFER,
    FALLBACK_FIBRAS_POR_TUBO,
    FALLBACK_TUBOS,
    MAX_FIBRAS_POR_TUBO,
    MAX_HILOS_TOTAL,
    MAX_TUBOS,
    _nombre_elemento,
    _parametros_materializacion,
    _propiedades_tipo,
    _to_float,
    _to_int,
    _validar_parametros,
    exigir_cable_tenant,
    exigir_fibra_tenant,
    exigir_proyecto_tenant,
)

router = APIRouter(prefix="/api", tags=["ftth-logica"])

@router.post(
    "/cables/{cable_id}/materializar-hilos",
    summary="Generar tubos e hilos de un cable (idempotente)",
    dependencies=[Depends(exigir_cable_tenant)],
)
def materializar_hilos(cable_id: int, forzar: bool = False, db: Session = Depends(get_db)) -> Dict[str, Any]:
    elemento = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == cable_id).first()
    if not elemento:
        raise HTTPException(404, f"El elemento #{cable_id} no existe.")
    if elemento.categoria not in CATEGORIAS_CON_HILOS:
        raise HTTPException(
            400,
            f"El elemento #{cable_id} es de categoría '{elemento.categoria}'. "
            "Solo los elementos de categoría 'cables' contienen tubos e hilos.",
        )

    tipo = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == elemento.tipo_id).first()
    params = _parametros_materializacion(tipo)
    advertencias = _validar_parametros(params, forzar)

    if tipo is None:
        advertencias.append(
            f"La plantilla (tipo_id {elemento.tipo_id}) ya no existe: se usaron "
            f"{params['tubos']} tubos × {params['fibras_por_loose']} fibras por defecto."
        )

    resumen = _materializar(
        elemento,
        params["tubos"] or 0,
        params["fibras_por_loose"] or 0,
        params["perfil"],
        db,
        etiqueta_tubo=params.get("etiqueta_tubo"),
    )
    db.commit()

    return {
        "cable_id": cable_id,
        "nombre": _nombre_elemento(elemento, tipo),
        "plantilla": {
            "id": elemento.tipo_id,
            "nombre_id": getattr(tipo, "nombre_id", None),
            "existe": tipo is not None,
        },
        "parametros": params,
        "resultado": resumen,
        "advertencias": advertencias,
        # Cable OZmap: extremos lógicos y reservas
        "extremo_A_id": elemento.extremo_A_id,
        "extremo_B_id": elemento.extremo_B_id,
        "reserva_A_m": elemento.reserva_A_m or 0,
        "reserva_B_m": elemento.reserva_B_m or 0,
    }


def _materializar(elemento, tubos: int, por_tubo: int, perfil, db: Session,
                 etiqueta_tubo: Optional[str] = None) -> Dict[str, int]:
    """
    Crea o completa tubos, hilos y extremos de un cable.

    Idempotente: la llave natural de cada tubo es (elemento_id, tubo_no) y la de
    cada hilo es (tubo_id, hilo_no_en_tubo). Lo que ya existe se conserva.
    `etiqueta_tubo` marca el contenedor de un cable DROP ("SIN BUFFER").
    """
    cable_id = elemento.id

    # --- Tubos ---
    tubos_existentes = {
        t.tubo_no: t
        for t in db.query(logica.FtthCableTubo).filter(logica.FtthCableTubo.elemento_id == cable_id).all()
    }
    tubos_creados = 0
    for n in range(1, tubos + 1):
        nombre_color, hex_color = logica.color_tia598(n)
        tubo = tubos_existentes.get(n)
        if tubo is None:
            tubo = logica.FtthCableTubo(
                proyecto_id=elemento.proyecto_id,
                elemento_id=cable_id,
                tubo_no=n,
                color=nombre_color,
                color_hex=hex_color,
                capacidad_fibras=por_tubo,
                etiqueta=etiqueta_tubo,
            )
            db.add(tubo)
            tubos_existentes[n] = tubo
            tubos_creados += 1
        else:
            # Se respeta lo capturado; solo se rellenan huecos
            if etiqueta_tubo and not tubo.etiqueta:
                tubo.etiqueta = etiqueta_tubo
            if not tubo.color:
                tubo.color = nombre_color
            if not tubo.color_hex:
                tubo.color_hex = hex_color
            if not tubo.capacidad_fibras:
                tubo.capacidad_fibras = por_tubo
    db.flush()

    # --- Hilos ---
    hilos_creados = 0
    hilos_existentes = 0
    hilos_ajustados = 0
    fibras_totales: List[logica.FtthCableFibra] = []
    for n in range(1, tubos + 1):
        tubo = tubos_existentes[n]
        actuales = {
            f.hilo_no_en_tubo: f
            for f in db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.tubo_id == tubo.id).all()
        }
        for h in range(1, por_tubo + 1):
            global_no = (n - 1) * por_tubo + h
            nombre_color, hex_color = logica.color_tia598(h)
            fibra = actuales.get(h)
            if fibra is None:
                fibra = logica.FtthCableFibra(
                    proyecto_id=elemento.proyecto_id,
                    elemento_id=cable_id,
                    tubo_id=tubo.id,
                    hilo_no_en_tubo=h,
                    hilo_global_no=global_no,
                    color=nombre_color,
                    color_hex=hex_color,
                    estado="libre",
                    perfil=perfil,
                )
                db.add(fibra)
                hilos_creados += 1
            else:
                hilos_existentes += 1
                if fibra.hilo_global_no != global_no:
                    fibra.hilo_global_no = global_no
                    hilos_ajustados += 1
                if not fibra.color:
                    fibra.color = nombre_color
                if not fibra.color_hex:
                    fibra.color_hex = hex_color
                if not fibra.estado:
                    fibra.estado = "libre"
                if not fibra.perfil and perfil:
                    fibra.perfil = perfil
            fibras_totales.append(fibra)
    db.flush()

    # --- Extremos A y B: se crean si faltan, nunca se reescriben ---
    extremos_creados = 0
    if fibras_totales:
        ids = [f.id for f in fibras_totales]
        existentes = {
            (e.fibra_id, e.extremo)
            for e in db.query(logica.FtthFibraExtremo).filter(logica.FtthFibraExtremo.fibra_id.in_(ids)).all()
        }
        for fibra in fibras_totales:
            for extremo in ("A", "B"):
                if (fibra.id, extremo) not in existentes:
                    db.add(
                        logica.FtthFibraExtremo(
                            proyecto_id=elemento.proyecto_id,
                            fibra_id=fibra.id,
                            extremo=extremo,
                        )
                    )
                    extremos_creados += 1
        db.flush()

    return {
        "tubos_creados": tubos_creados,
        "tubos_existentes": tubos - tubos_creados,
        "hilos_creados": hilos_creados,
        "hilos_existentes": hilos_existentes,
        "hilos_ajustados": hilos_ajustados,
        "extremos_creados": extremos_creados,
    }


# ── Consulta de hilos ─────────────────────────────────────────────────────────

def _serializar_extremos(db: Session, ids_fibras: List[int]) -> Dict[int, Dict[str, Any]]:
    """Devuelve {fibra_id: {'A': {...}, 'B': {...}}} para las fibras indicadas."""
    mapa: Dict[int, Dict[str, Any]] = {}
    if not ids_fibras:
        return mapa
    filas = (
        db.query(logica.FtthFibraExtremo)
        .filter(logica.FtthFibraExtremo.fibra_id.in_(ids_fibras))
        .all()
    )
    for e in filas:
        mapa.setdefault(e.fibra_id, {})[e.extremo] = {
            "id": e.id,
            "nodo_id": e.nodo_id,
            "holgura_m": e.holgura_m,
        }
    return mapa


@router.get(
    "/cables/{cable_id}/hilos",
    summary="Árbol tubo → hilo de un cable",
    dependencies=[Depends(exigir_cable_tenant)],
)
def obtener_hilos(
    cable_id: int,
    estado: Optional[str] = None,
    tubo: Optional[int] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    elemento = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == cable_id).first()
    if not elemento:
        raise HTTPException(404, f"El elemento #{cable_id} no existe.")
    if elemento.categoria not in CATEGORIAS_CON_HILOS:
        raise HTTPException(
            400,
            f"El elemento #{cable_id} es de categoría '{elemento.categoria}': no contiene hilos.",
        )

    tipo = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == elemento.tipo_id).first()
    tubos_db = (
        db.query(logica.FtthCableTubo)
        .filter(logica.FtthCableTubo.elemento_id == cable_id)
        .order_by(logica.FtthCableTubo.tubo_no)
        .all()
    )
    fibras_db = (
        db.query(logica.FtthCableFibra)
        .filter(logica.FtthCableFibra.elemento_id == cable_id)
        .order_by(logica.FtthCableFibra.hilo_global_no)
        .all()
    )
    extremos = _serializar_extremos(db, [f.id for f in fibras_db])

    conteo: Dict[str, int] = {e: 0 for e in logica.ESTADOS_FIBRA}
    sin_anclar = 0
    por_tubo: Dict[int, List[Dict[str, Any]]] = {}
    for f in fibras_db:
        conteo[f.estado] = conteo.get(f.estado, 0) + 1
        ext = extremos.get(f.id, {})
        if not any((ext.get(x) or {}).get("nodo_id") for x in ("A", "B")):
            sin_anclar += 1
        tubo_db = next((t for t in tubos_db if t.id == f.tubo_id), None)
        numero_tubo = tubo_db.tubo_no if tubo_db else None
        if estado and f.estado != estado:
            continue
        if tubo is not None and numero_tubo != tubo:
            continue
        por_tubo.setdefault(numero_tubo or 0, []).append({
            "id": f.id,
            "tubo_no": numero_tubo,
            "hilo_no_en_tubo": f.hilo_no_en_tubo,
            "hilo_global_no": f.hilo_global_no,
            "nombre": f"T{(numero_tubo or 0):02d}-H{f.hilo_no_en_tubo:02d}",
            "color": f.color,
            "color_hex": f.color_hex,
            "estado": f.estado,
            "perfil": f.perfil,
            "extremos": ext,
        })

    advertencias: List[str] = []
    if not tubos_db:
        advertencias.append(
            "Este cable aún no tiene tubos ni hilos generados. "
            "Usa «Materializar hilos» para crearlos desde su plantilla."
        )
    if sin_anclar:
        advertencias.append(
            f"{sin_anclar} hilo(s) sin extremo anclado a una caja o manga: "
            "todavía no se puede afirmar en qué nodo terminan."
        )

    return {
        "cable_id": cable_id,
        "nombre": _nombre_elemento(elemento, tipo),
        "categoria": elemento.categoria,
        "plantilla": {
            "id": elemento.tipo_id,
            "nombre_id": getattr(tipo, "nombre_id", None),
            "existe": tipo is not None,
            "propiedades": _propiedades_tipo(tipo),
        },
        "resumen": {
            "materializado": bool(tubos_db),
            "tubos": len(tubos_db),
            "hilos": len(fibras_db),
            "por_estado": conteo,
            "sin_extremo_anclado": sin_anclar,
        },
        # Cable OZmap: extremos lógicos y reservas
        "extremo_A_id": elemento.extremo_A_id,
        "extremo_B_id": elemento.extremo_B_id,
        "reserva_A_m": elemento.reserva_A_m or 0,
        "reserva_B_m": elemento.reserva_B_m or 0,
        "tubos": [
            {
                "id": t.id,
                "tubo_no": t.tubo_no,
                "color": t.color,
                "color_hex": t.color_hex,
                "capacidad_fibras": t.capacidad_fibras,
                "etiqueta": t.etiqueta,
                "hilos": por_tubo.get(t.tubo_no, []),
            }
            for t in tubos_db
        ],
        "advertencias": advertencias,
    }


@router.put(
    "/fibras/{fibra_id}",
    summary="Actualizar estado o perfil de un hilo",
    dependencies=[Depends(exigir_fibra_tenant)],
)
def actualizar_fibra(fibra_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)) -> Dict[str, Any]:
    fibra = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fibra_id).first()
    if not fibra:
        raise HTTPException(404, f"El hilo #{fibra_id} no existe.")

    if "estado" in payload:
        nuevo = str(payload["estado"] or "").strip().lower()
        if nuevo not in logica.ESTADOS_FIBRA:
            raise HTTPException(
                400,
                f"Estado '{payload['estado']}' no válido. Permitidos: {', '.join(logica.ESTADOS_FIBRA)}.",
            )
        fibra.estado = nuevo
    if "perfil" in payload:
        fibra.perfil = payload["perfil"]

    tubo_db = db.query(logica.FtthCableTubo).filter(logica.FtthCableTubo.id == fibra.tubo_id).first()
    numero_tubo = tubo_db.tubo_no if tubo_db else 0
    db.commit()
    db.refresh(fibra)
    return {
        "id": fibra.id,
        "estado": fibra.estado,
        "perfil": fibra.perfil,
        "cable_id": fibra.elemento_id,
        "tubo_no": numero_tubo,
        "nombre": f"T{numero_tubo:02d}-H{fibra.hilo_no_en_tubo:02d}",
        "hilo_global_no": fibra.hilo_global_no,
    }


class ExtremoUpdate(BaseModel):
    nodo_id: Optional[int] = None
    holgura_m: Optional[float] = None


def _exigir_extremo_tenant(
    fibra_id: int,
    payload: ExtremoUpdate,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
) -> None:
    exigir_fibra_tenant(fibra_id, db, usuario)
    if payload.nodo_id is not None:
        elemento_del_tenant(db, payload.nodo_id, usuario)


@router.put(
    "/fibras/{fibra_id}/extremos/{extremo}",
    summary="Anclar el extremo de un hilo a un nodo (caja, manga, ODF...)",
    dependencies=[Depends(_exigir_extremo_tenant)],
)
def actualizar_extremo(
    fibra_id: int,
    extremo: str,
    payload: ExtremoUpdate,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    letra = (extremo or "").strip().upper()
    if letra not in ("A", "B"):
        raise HTTPException(400, f"Extremo '{extremo}' no válido: use A o B.")

    fila = (
        db.query(logica.FtthFibraExtremo)
        .filter(logica.FtthFibraExtremo.fibra_id == fibra_id, logica.FtthFibraExtremo.extremo == letra)
        .first()
    )
    if not fila:
        raise HTTPException(
            404,
            f"El hilo #{fibra_id} no tiene extremo {letra}. "
            "Materializa los hilos del cable antes de anclar extremos.",
        )

    if payload.nodo_id is not None:
        nodo = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == payload.nodo_id).first()
        if not nodo:
            raise HTTPException(404, f"El nodo #{payload.nodo_id} no existe.")

        # Regla de Validación: Si el extremo B ya está asignado a otro nodo, permitir reasignación si
        # el nodo anterior es infraestructura (poste, ducto) o comparte el mismo poste de anclaje.
        if letra == "B" and fila.nodo_id is not None and fila.nodo_id != payload.nodo_id:
            nodo_anterior = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == fila.nodo_id).first()
            es_infra = nodo_anterior is None or (nodo_anterior.categoria or "").lower() in CATEGORIAS_SIN_CONMUTAR
            mismo_poste = (
                nodo_anterior is not None and (
                    nodo.poste_ref_id == nodo_anterior.id or
                    nodo_anterior.poste_ref_id == nodo.id or
                    (nodo.poste_ref_id is not None and nodo.poste_ref_id == nodo_anterior.poste_ref_id)
                )
            )
            if not (es_infra or mismo_poste):
                raise HTTPException(
                    400,
                    f"El hilo #{fibra_id} ya se encuentra sangrado/terminado en el nodo #{fila.nodo_id}."
                )
        fila.nodo_id = payload.nodo_id
    # Desanclar explícitamente: si el cliente envía "nodo_id": null, se limpia el anclaje.
    enviados = getattr(payload, "model_fields_set", None)
    if enviados is None:
        enviados = getattr(payload, "__fields_set__", set()) or set()
    if "nodo_id" in enviados and payload.nodo_id is None:
        fila.nodo_id = None
    if payload.holgura_m is not None:
        fila.holgura_m = payload.holgura_m

    db.commit()
    db.refresh(fila)

    # Sincronizar el extremo a nivel de elemento cable a partir de la verdad de los hilos
    fibra = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fibra_id).first()
    if fibra and fibra.elemento_id:
        sincronizar_extremos_cable(db, fibra.elemento_id)

    advertencias: List[str] = []
    if fila.nodo_id is not None:
        nodo = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == fila.nodo_id).first()
        if nodo and nodo.categoria in ("poste", "ducto", "luminaria", "switches"):
            advertencias.append(
                f"El elemento #{nodo.id} es '{nodo.categoria}': un {'ducto' if nodo.categoria == 'ducto' else 'poste'} "
                "no conmuta hilos. El extremo quedó registrado, pero no habrá continuidad aquí."
            )

    return {
        "fibra_id": fila.fibra_id,
        "extremo": fila.extremo,
        "nodo_id": fila.nodo_id,
        "holgura_m": fila.holgura_m,
        "advertencias": advertencias,
    }


def sincronizar_extremos_cable(db: Session, cable_id: int) -> Dict[str, Optional[int]]:
    """
    Sincroniza los campos de extremo lógico (extremo_A_id y extremo_B_id) del elemento cable
    en FtthElemento a partir de las filas reales en ftth_fibra_extremos.
    Garantiza que la información a nivel de cable siempre derive de la verdad de los hilos.
    """
    from collections import Counter
    cable = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == cable_id).first()
    if not cable:
        return {"extremo_A_id": None, "extremo_B_id": None}

    fibras = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.elemento_id == cable_id).all()
    if not fibras:
        return {
            "extremo_A_id": cable.extremo_A_id,
            "extremo_B_id": cable.extremo_B_id,
        }

    fibra_ids = [f.id for f in fibras]
    extremos = (
        db.query(logica.FtthFibraExtremo)
        .filter(logica.FtthFibraExtremo.fibra_id.in_(fibra_ids))
        .all()
    )

    exts_A = [e.nodo_id for e in extremos if e.extremo == "A" and e.nodo_id is not None]
    exts_B = [e.nodo_id for e in extremos if e.extremo == "B" and e.nodo_id is not None]

    nuevo_A = Counter(exts_A).most_common(1)[0][0] if exts_A else None
    nuevo_B = Counter(exts_B).most_common(1)[0][0] if exts_B else None

    cable.extremo_A_id = nuevo_A
    cable.extremo_B_id = nuevo_B

    props = dict(cable.propiedades_instancia or {})
    if nuevo_A is not None:
        props["extremo_A_id"] = nuevo_A
    elif "extremo_A_id" in props and len(exts_A) == 0:
        props.pop("extremo_A_id", None)

    if nuevo_B is not None:
        props["extremo_B_id"] = nuevo_B
    elif "extremo_B_id" in props and len(exts_B) == 0:
        props.pop("extremo_B_id", None)

    cable.propiedades_instancia = props
    db.commit()
    db.refresh(cable)
    return {"extremo_A_id": nuevo_A, "extremo_B_id": nuevo_B}


# ── Cables de un proyecto (vista para la interfaz) ────────────────────────────

def _conteos_logicos(db: Session, ids_cables: List[int]) -> Dict[str, Dict[int, int]]:
    """{'tubos': {cable_id: n}, 'hilos': {...}, 'libres': {...}} en 3 consultas."""
    if not ids_cables:
        return {"tubos": {}, "hilos": {}, "libres": {}}
    tubos = dict(
        db.query(logica.FtthCableTubo.elemento_id, func.count(logica.FtthCableTubo.id))
        .filter(logica.FtthCableTubo.elemento_id.in_(ids_cables))
        .group_by(logica.FtthCableTubo.elemento_id)
        .all()
    )
    hilos = dict(
        db.query(logica.FtthCableFibra.elemento_id, func.count(logica.FtthCableFibra.id))
        .filter(logica.FtthCableFibra.elemento_id.in_(ids_cables))
        .group_by(logica.FtthCableFibra.elemento_id)
        .all()
    )
    libres = dict(
        db.query(logica.FtthCableFibra.elemento_id, func.count(logica.FtthCableFibra.id))
        .filter(
            logica.FtthCableFibra.elemento_id.in_(ids_cables),
            logica.FtthCableFibra.estado == "libre",
        )
        .group_by(logica.FtthCableFibra.elemento_id)
        .all()
    )
    return {"tubos": tubos, "hilos": hilos, "libres": libres}


@router.get(
    "/proyectos/{proyecto_id}/cables",
    summary="Cables del proyecto con su estado lógico (tubos/hilos)",
    dependencies=[Depends(exigir_proyecto_tenant)],
)
def listar_cables(proyecto_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    cables = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == proyecto_id,
            fisicos.FtthElemento.categoria == "cables",
        )
        .order_by(fisicos.FtthElemento.id)
        .all()
    )
    tipos = {
        t.id: t
        for t in db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.proyecto_id == proyecto_id).all()
    }
    conteos = _conteos_logicos(db, [c.id for c in cables])
    advertencias: List[str] = []
    salida: List[Dict[str, Any]] = []

    for cable in cables:
        tipo = tipos.get(cable.tipo_id)
        props = _propiedades_tipo(tipo)
        params = _parametros_materializacion(tipo)
        motivo = None
        try:
            avisos_cable = _validar_parametros(params, False)
        except HTTPException as e:
            avisos_cable = []
            motivo = str(e.detail)
        if tipo is None:
            motivo = motivo or (
                f"La plantilla (tipo_id {cable.tipo_id}) ya no existe; se materializaría con "
                f"{FALLBACK_TUBOS} tubos × {FALLBACK_FIBRAS_POR_TUBO} fibras por defecto."
            )
        geo = cable.coords_json or []
        avisos = avisos_cable if motivo is None else [motivo]
        salida.append({
            "cable_id": cable.id,
            "nombre": _nombre_elemento(cable, tipo),
            "categoria": cable.categoria,
            "plantilla": {
                "id": cable.tipo_id,
                "nombre_id": getattr(tipo, "nombre_id", None),
                "existe": tipo is not None,
                "looses": props.get("looses"),
                "fibras_por_loose": props.get("fibrasLoose"),
                "fibras_declaradas": props.get("fibras"),
                "perfil": props.get("perfil"),
                # Estructura de la plantilla: con_buffer | drop ('' en tipos antiguos)
                "estructura": props.get("estructura"),
                "plantilla_visual": props.get("plantilla_visual"),
            },
            "geometria": {"tipo": "LineString" if geo else "sin_coords", "puntos": len(geo)},
            "materializado": conteos["tubos"].get(cable.id, 0) > 0,
            "tubos": conteos["tubos"].get(cable.id, 0),
            "hilos": conteos["hilos"].get(cable.id, 0),
            "hilos_libres": conteos["libres"].get(cable.id, 0),
            "hilos_esperados": params["hilos_totales"],
            "puede_materializar": motivo is None,
            "advertencias": avisos,
            # Cable OZmap: extremos lógicos y reservas
            "extremo_A_id": cable.extremo_A_id,
            "extremo_B_id": cable.extremo_B_id,
            "reserva_A_m": cable.reserva_A_m or 0,
            "reserva_B_m": cable.reserva_B_m or 0,
        })
        advertencias.extend(f"Cable #{cable.id}: {a}" for a in avisos)

    return {
        "proyecto_id": proyecto_id,
        "total": len(salida),
        "cables": salida,
        "advertencias": advertencias,
    }


@router.post(
    "/proyectos/{proyecto_id}/materializar-todos",
    summary="Materializar hilos de todos los cables (dry_run por defecto)",
    dependencies=[Depends(exigir_proyecto_tenant)],
)
def materializar_todos(
    proyecto_id: int,
    dry_run: bool = True,
    solo_faltantes: bool = True,
    forzar: bool = False,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    cables = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == proyecto_id,
            fisicos.FtthElemento.categoria == "cables",
        )
        .order_by(fisicos.FtthElemento.id)
        .all()
    )
    tipos = {
        t.id: t
        for t in db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.proyecto_id == proyecto_id).all()
    }
    conteos = _conteos_logicos(db, [c.id for c in cables])
    detalle: List[Dict[str, Any]] = []
    procesados = 0
    omitidos = 0
    errores = 0

    for cable in cables:
        tipo = tipos.get(cable.tipo_id)
        nombre = _nombre_elemento(cable, tipo)
        tubos_actuales = conteos["tubos"].get(cable.id, 0)
        if solo_faltantes and tubos_actuales > 0:
            omitidos += 1
            detalle.append({
                "cable_id": cable.id,
                "nombre": nombre,
                "accion": "omitido",
                "detalle": f"Ya tiene {tubos_actuales} tubos y {conteos['hilos'].get(cable.id, 0)} hilos.",
            })
            continue

        params = _parametros_materializacion(tipo)
        try:
            avisos_cable = _validar_parametros(params, forzar)
        except HTTPException as e:
            errores += 1
            detalle.append({
                "cable_id": cable.id,
                "nombre": nombre,
                "accion": "error",
                "detalle": str(e.detail),
            })
            continue

        if dry_run:
            procesados += 1
            detalle.append({
                "cable_id": cable.id,
                "nombre": nombre,
                "accion": "crearía",
                "detalle": (
                    f"{params['tubos']} tubos × {params['fibras_por_loose']} fibras "
                    f"= {params['hilos_totales']} hilos (+ {2 * (params['hilos_totales'] or 0)} extremos)"
                ),
                "advertencias": avisos_cable,
            })
            continue

        resumen = _materializar(
            cable,
            params["tubos"] or 0,
            params["fibras_por_loose"] or 0,
            params["perfil"],
            db,
        )
        db.commit()
        procesados += 1
        detalle.append({
            "cable_id": cable.id,
            "nombre": nombre,
            "accion": "materializado",
            "detalle": resumen,
            "advertencias": avisos_cable,
        })

    return {
        "proyecto_id": proyecto_id,
        "dry_run": dry_run,
        "solo_faltantes": solo_faltantes,
        "cables_encontrados": len(cables),
        "cables_procesados": procesados,
        "cables_omitidos": omitidos,
        "cables_con_error": errores,
        "detalle": detalle,
        "nota": "Simulación: no se escribió nada en la base de datos." if dry_run else "Cambios aplicados.",
    }


# ═════════════════════════════════════════════════════════════════════════════
# F3 — Interior del nodo: bandejas, dispositivos y puertos
# ═════════════════════════════════════════════════════════════════════════════

# Categorías que NO conmutan hilos (ver docs/DISENO_CAPA_LOGICA.md §4.6, invariante I17)
CATEGORIAS_SIN_CONMUTAR = ("poste", "ducto", "luminaria", "switches", "cables")

# Categorías que sí actúan como nodo de interconexión
CATEGORIAS_NODO = ("cajanap", "manga", "odf", "armario", "olt", "splitter", "fusion")

TIPOS_BANDEJA = ("empalme", "paso", "splitter", "mixta")
# Aparatos que se pueden instalar dentro de un nodo. Todo lo que se cree en
# "Tipos de objetos" con estas categorías se puede añadir al diagrama.
TIPOS_DISPOSITIVO = ("splitter", "adaptador", "wdm", "pigtail", "switch", "olt", "fusion", "odf")

# Categorías de aparato que NO necesitan puertos (no se dividen ni conectan por puerto)
TIPOS_SIN_PUERTOS = ("fusion",)
