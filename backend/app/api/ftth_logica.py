"""
Router de la CAPA LÓGICA FTTH — contención de hilos.

Diseño no destructivo (docs/DISENO_CAPA_LOGICA.md §12):
- Solo crea/lee/escribe las tablas NUEVAS `ftth_cable_tubos`, `ftth_cable_fibras`,
  `ftth_fibra_extremos` y `ftth_diagrama_posiciones`.
- No modifica el GeoJSON de `/api/elementos/todos` ni el comportamiento del mapa.
- La materialización es IDEMPOTENTE: re-ejecutarla nunca duplica ni destruye
  estado capturado (estado de hilo, extremos anclados).

Materialización de un cable (Anexo B del diseño):
    plantilla.propiedades.looses      -> número de tubos (fallback 12)
    plantilla.propiedades.fibrasLoose -> fibras por tubo (fallback 12)
    plantilla.propiedades.fibras      -> total declarado (se valida, no se impone)
"""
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
from app.domain.trazabilidad_optica import enriquecer_diagrama_con_trazabilidad

router = APIRouter(prefix="/api", tags=["ftth-logica"])

# Límites de seguridad: evitan materializaciones accidentales enormes
MAX_TUBOS = 96
MAX_FIBRAS_POR_TUBO = 48
MAX_HILOS_TOTAL = 3456

FALLBACK_TUBOS = 12
FALLBACK_FIBRAS_POR_TUBO = 12

# Etiqueta del contenedor de un cable DROP: no es un buffer, es el hueco de las
# fibras sueltas que salen directas del jacket. Se guarda en el tubo para que la
# pestaña Hilos y el diagrama sepan que ahí no hay buffer que valga.
ETIQUETA_SIN_BUFFER = "SIN BUFFER"

CATEGORIAS_CON_HILOS = ("cables",)


# ── Utilidades ────────────────────────────────────────────────────────────────

def _to_int(valor: Any, default: Optional[int] = None) -> Optional[int]:
    if valor is None or valor == "":
        return default
    try:
        return int(float(valor))
    except (TypeError, ValueError):
        return default


def _to_float(valor: Any, default: Optional[float] = None) -> Optional[float]:
    if valor is None or valor == "":
        return default
    try:
        return float(valor)
    except (TypeError, ValueError):
        return default


def _propiedades_tipo(tipo) -> Dict[str, Any]:
    return dict(getattr(tipo, "propiedades", None) or {})


def _nombre_elemento(elemento, tipo) -> str:
    """Nombre visible de un elemento, sin depender de que la plantilla exista."""
    inst = dict(elemento.propiedades_instancia or {})
    props = _propiedades_tipo(tipo)
    return (
        inst.get("name")
        or inst.get("nombre")
        or props.get("codigo")
        or props.get("nombre")
        or getattr(tipo, "nombre_id", None)
        or f"Elemento #{elemento.id}"
    )


def _parametros_materializacion(tipo) -> Dict[str, Any]:
    """Lee los parámetros de contención desde la plantilla, con valores por defecto."""
    props = _propiedades_tipo(tipo)
    tubos = _to_int(props.get("looses"), FALLBACK_TUBOS)
    por_tubo = _to_int(props.get("fibrasLoose"), FALLBACK_FIBRAS_POR_TUBO)
    declarado = _to_int(props.get("fibras"), None)
    estructura = str(props.get("estructura") or "").strip().lower()
    es_drop = estructura == logica.ESTRUCTURA_DROP
    return {
        "tubos": tubos,
        "fibras_por_loose": por_tubo,
        "hilos_totales": (tubos or 0) * (por_tubo or 0),
        "fibras_declaradas": declarado,
        "perfil": props.get("perfil"),
        "atenuacion_km_db": props.get("atenuacion"),
        # Estructura de la plantilla: 'con_buffer' o 'drop' ('' en tipos antiguos)
        "estructura": estructura,
        "etiqueta_tubo": ETIQUETA_SIN_BUFFER if es_drop else None,
    }


def _validar_parametros(params: Dict[str, Any], forzar: bool) -> List[str]:
    """Devuelve advertencias; lanza HTTPException si hay error bloqueante (invariante I1)."""
    advertencias: List[str] = []
    tubos = params["tubos"] or 0
    por_tubo = params["fibras_por_loose"] or 0
    total = params["hilos_totales"] or 0
    declarado = params["fibras_declaradas"]

    if tubos < 1:
        raise HTTPException(400, "La plantilla no define tubos (looses) y no se pudo usar el valor por defecto.")
    if por_tubo < 1:
        raise HTTPException(400, "La plantilla no define fibras por loose y no se pudo usar el valor por defecto.")

    if tubos > MAX_TUBOS or por_tubo > MAX_FIBRAS_POR_TUBO or total > MAX_HILOS_TOTAL:
        raise HTTPException(
            400,
            f"Contención fuera de rango: {tubos} tubos × {por_tubo} fibras = {total} hilos "
            f"(máximo permitido {MAX_HILOS_TOTAL}). Revisa la plantilla.",
        )

    if declarado is not None and declarado != total:
        mensaje = (
            f"La plantilla declara {declarado} fibras pero {tubos} tubos × {por_tubo} fibras = {total}. "
            f"Corrige la plantilla, o usa forzar=true para materializar {total} hilos."
        )
        if not forzar:
            raise HTTPException(400, mensaje)
        advertencias.append(mensaje)

    if declarado is None:
        advertencias.append(
            "La plantilla no declara el total de fibras: se usaron los valores de tubos y fibras por loose."
        )

    return advertencias


# ── Materialización ───────────────────────────────────────────────────────────

@router.post("/cables/{cable_id}/materializar-hilos", summary="Generar tubos e hilos de un cable (idempotente)")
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


@router.get("/cables/{cable_id}/hilos", summary="Árbol tubo → hilo de un cable")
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


@router.put("/fibras/{fibra_id}", summary="Actualizar estado o perfil de un hilo")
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


@router.put("/fibras/{fibra_id}/extremos/{extremo}", summary="Anclar el extremo de un hilo a un nodo (caja, manga, ODF...)")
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


@router.get("/proyectos/{proyecto_id}/cables", summary="Cables del proyecto con su estado lógico (tubos/hilos)")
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


@router.post("/proyectos/{proyecto_id}/materializar-todos", summary="Materializar hilos de todos los cables (dry_run por defecto)")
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
# Pérdida típica de un manguito de fusión (dB)
ATENUACION_FUSION_DB = 0.1

# Atenuación nominal de splitters PLC balanceados (dB)
# El tope de tamaño de un splitter vive en el modelo (logica.MAX_SPLITTER_*), que
# es donde también lo consulta el catálogo de tipos.
ATENUACION_SPLITTER = {
    "1x2": 3.6, "1x4": 7.3, "1x8": 10.7, "1x16": 13.7, "1x32": 16.9, "1x64": 20.5,
    "2x2": 3.6, "2x4": 7.3, "2x8": 10.7, "2x16": 13.7, "2x32": 16.9,
}
ATENUACION_ADAPTADOR_DB = 0.3


class BandejaCreate(BaseModel):
    bandeja_no: Optional[int] = None
    tipo: str = "empalme"
    slots: Optional[int] = 12
    etiqueta: Optional[str] = None


class DispositivoCreate(BaseModel):
    tipo: str = "splitter"
    tipo_id: Optional[int] = None
    bandeja_id: Optional[int] = None
    division: Optional[str] = None
    puertos_in: Optional[int] = None
    puertos_out: Optional[int] = None
    tipo_conector: Optional[str] = None
    serie: Optional[str] = None
    atenuacion_db: Optional[float] = None
    estado: Optional[str] = None


class DispositivoNota(BaseModel):
    serie: Optional[str] = None
    tipo_id: Optional[int] = None
    atenuacion_db: Optional[float] = None
    potencia_manual_dbm: Optional[float] = None
    observaciones: Optional[str] = None
    implantado: Optional[bool] = None
    cliente: Optional[bool] = None
    clase: Optional[str] = None
    propiedades: Optional[Dict[str, Any]] = None
    etiquetas: Optional[Union[List[str], str]] = None
    etiqueta: Optional[str] = None
    etiquetas_colores: Optional[Dict[str, str]] = None


class PuertoUpdate(BaseModel):
    potencia_instalacion: Optional[float] = None
    potencia_actual: Optional[float] = None
    bloqueado: Optional[bool] = None
    etiquetas: Optional[str] = None
    observacion: Optional[str] = None
    atenuacion_db: Optional[float] = None
    limpiar_potencia_instalacion: Optional[bool] = False
    limpiar_potencia_actual: Optional[bool] = False


def _parsear_division(division) -> Optional[tuple]:
    """
    '1x8' -> (1, 8). Delega en el parser compartido del modelo para que el
    catálogo de tipos y la materialización no se desincronicen.

    Acepta también el formato que guarda el formulario de Tipos de objetos:
        '1x8 (10.7 dB)' -> (1, 8)
        '1 x 16'        -> (1, 16)
    """
    return logica.parsear_division(division)


def _nodo_para_conmutar(elem_id: int, db: Session):
    """Devuelve el elemento validando que puede alojar bandejas y dispositivos."""
    elemento = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == elem_id).first()
    if not elemento:
        raise HTTPException(404, f"El elemento #{elem_id} no existe.")
    categoria = (elemento.categoria or "").lower()
    if categoria in CATEGORIAS_SIN_CONMUTAR:
        nombre = "un ducto" if categoria == "ducto" else f"«{categoria}»"
        raise HTTPException(
            400,
            f"El elemento #{elem_id} es {nombre}: no conmuta hilos. "
            "Las bandejas, splitters y adaptadores van en cajas NAP, mangas, ODF, armarios u OLT.",
        )
    return elemento


@router.post("/elementos/{elem_id}/bandejas", summary="Crear una bandeja dentro de un nodo")
def crear_bandeja(elem_id: int, payload: BandejaCreate, db: Session = Depends(get_db)) -> Dict[str, Any]:
    elemento = _nodo_para_conmutar(elem_id, db)

    tipo = str(payload.tipo or "empalme").strip().lower()
    if tipo not in TIPOS_BANDEJA:
        raise HTTPException(400, f"Tipo de bandeja «{payload.tipo}» no válido. Permitidos: {', '.join(TIPOS_BANDEJA)}.")

    existentes = (
        db.query(logica.FtthBandeja)
        .filter(logica.FtthBandeja.elemento_id == elem_id)
        .order_by(logica.FtthBandeja.bandeja_no)
        .all()
    )
    advertencias: List[str] = []

    if payload.bandeja_no is None:
        numero = (existentes[-1].bandeja_no + 1) if existentes else 1
    else:
        numero = int(payload.bandeja_no)
        if any(b.bandeja_no == numero for b in existentes):
            raise HTTPException(409, f"La bandeja {numero} ya existe en el elemento #{elem_id}.")

    slots = payload.slots
    if slots is not None and (slots < 1 or slots > 144):
        raise HTTPException(400, f"La bandeja no puede tener {slots} posiciones (rango 1..144).")

    bandeja = logica.FtthBandeja(
        proyecto_id=elemento.proyecto_id,
        elemento_id=elem_id,
        bandeja_no=numero,
        tipo=tipo,
        slots=slots,
        etiqueta=payload.etiqueta,
    )
    db.add(bandeja)
    db.commit()
    db.refresh(bandeja)

    if not existentes:
        advertencias.append(
            "Es la primera bandeja del nodo. Los empalmes se registrarán por bandeja y posición (slot) en la fase siguiente."
        )

    return {
        "id": bandeja.id,
        "elemento_id": bandeja.elemento_id,
        "bandeja_no": bandeja.bandeja_no,
        "tipo": bandeja.tipo,
        "slots": bandeja.slots,
        "etiqueta": bandeja.etiqueta,
        "advertencias": advertencias,
    }


@router.post("/elementos/{elem_id}/dispositivos", summary="Instalar un dispositivo y generar sus puertos")
def crear_dispositivo(elem_id: int, payload: DispositivoCreate, db: Session = Depends(get_db)) -> Dict[str, Any]:
    elemento = _nodo_para_conmutar(elem_id, db)

    tipo = str(payload.tipo or "splitter").strip().lower()
    if tipo not in TIPOS_DISPOSITIVO:
        raise HTTPException(400, f"Tipo de dispositivo «{payload.tipo}» no válido. Permitidos: {', '.join(TIPOS_DISPOSITIVO)}.")

    advertencias: List[str] = []

    # ── Plantilla opcional (reutiliza ftth_tipos) ─────────────────────────
    props: Dict[str, Any] = {}
    if payload.tipo_id is not None:
        plantilla = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == payload.tipo_id).first()
        if not plantilla:
            raise HTTPException(404, f"La plantilla (tipo_id {payload.tipo_id}) no existe.")
        props = _propiedades_tipo(plantilla)

    # ── Bandeja (debe pertenecer al mismo nodo) ───────────────────────────
    bandeja_id = payload.bandeja_id
    if bandeja_id is not None:
        bandeja = db.query(logica.FtthBandeja).filter(logica.FtthBandeja.id == bandeja_id).first()
        if not bandeja:
            raise HTTPException(404, f"La bandeja #{bandeja_id} no existe.")
        if bandeja.elemento_id != elem_id:
            raise HTTPException(
                400,
                f"La bandeja #{bandeja_id} pertenece al elemento #{bandeja.elemento_id}, no al #{elem_id}.",
            )

    # ── División y número de puertos ──────────────────────────────────────
    division = payload.division or props.get("relacion_division") or props.get("division")
    entradas = payload.puertos_in
    salidas = payload.puertos_out
    parsed = _parsear_division(division)
    if parsed:
        division = f"{parsed[0]}x{parsed[1]}"
        entradas = entradas if entradas is not None else parsed[0]
        salidas = salidas if salidas is not None else parsed[1]
    if entradas is None:
        entradas = _to_int(props.get("entradas"), None)
    if salidas is None:
        salidas = _to_int(props.get("salidas"), None) or _to_int(props.get("puertos"), None)

    if tipo == "splitter":
        entradas = entradas if entradas is not None else 1
        if not salidas:
            # Si venía de una plantilla, se le dice cuál hay que arreglar.
            nombre_tipo = getattr(plantilla, "nombre_id", None) if payload.tipo_id else None
            pista = (
                f"La plantilla «{nombre_tipo}» no define la división: edítala en "
                "Tipos de objetos y elige su división (por ejemplo 1 x 16)."
                if nombre_tipo else
                "Indica la división (por ejemplo 1x16) o elige una plantilla de "
                "splitter que ya la defina."
            )
            raise HTTPException(400, f"No se puede materializar el splitter. {pista}")
        # Limite del catalogo: 1x64 es el mayor splitter admitido.
        if salidas > logica.MAX_SPLITTER_SALIDAS:
            raise HTTPException(
                400,
                f"Un splitter no puede tener {salidas} salidas: "
                f"el máximo es 1x{logica.MAX_SPLITTER_SALIDAS}.",
            )
        if entradas not in (1, 2):
            raise HTTPException(
                400,
                f"Un splitter solo admite 1 o 2 entradas (se pidieron {entradas}).",
            )
        division = division or f"{entradas}x{salidas}"
    else:
        # Adaptadores / WDM / pigtails / switches: puertos bidireccionales.
        # Una fusión (manguito de empalme) NO tiene puertos: es el punto donde se
        # unen dos hilos, así que 0 puertos es válido.
        entradas = 0
        if tipo in TIPOS_SIN_PUERTOS:
            salidas = salidas or 0
        elif not salidas:
            if tipo == "olt":
                salidas = 8
            else:
                raise HTTPException(400, f"Indica cuántos puertos tiene el {tipo} (por ejemplo 12).")

    total = (entradas or 0) + (salidas or 0)
    if salidas > 256 or total > 256:
        raise HTTPException(400, f"Demasiados puertos ({total}). El máximo por dispositivo es 256.")

    # ── Atenuación ────────────────────────────────────────────────────────
    atenuacion = payload.atenuacion_db
    if atenuacion is None:
        atenuacion = _to_float(props.get("atenuacion"), None)
    if atenuacion is None and tipo == "splitter":
        atenuacion = ATENUACION_SPLITTER.get(division)
        if atenuacion is None:
            advertencias.append(
                f"No hay atenuación nominal conocida para «{division}»: se registrará sin pérdida y podrás ajustarla."
            )
    if atenuacion is None and tipo in ("adaptador", "wdm", "odf", "olt"):
        atenuacion = ATENUACION_ADAPTADOR_DB
    if atenuacion is None and tipo in TIPOS_SIN_PUERTOS:
        atenuacion = ATENUACION_FUSION_DB

    # ── Aviso si ya existe uno igual en el mismo nodo ─────────────────────
    repetidos = (
        db.query(logica.FtthDispositivo)
        .filter(
            logica.FtthDispositivo.elemento_id == elem_id,
            logica.FtthDispositivo.tipo == tipo,
            logica.FtthDispositivo.division == division,
        )
        .count()
    )
    if repetidos:
        advertencias.append(f"Ya existe(n) {repetidos} dispositivo(s) «{tipo} {division}» en este nodo.")

    return _persistir_dispositivo(
        elemento, elem_id, tipo, division, entradas, salidas, atenuacion,
        bandeja_id, payload, props, advertencias, db,
    )


def _persistir_dispositivo(elemento, elem_id, tipo, division, entradas, salidas, atenuacion,
                           bandeja_id, payload, props, advertencias, db: Session) -> Dict[str, Any]:
    """Crea el dispositivo y genera sus puertos a partir de la división (invariante I13)."""
    serie_auto = (payload.serie or "").strip() or None
    if not serie_auto and tipo == "splitter":
        total_splitters = (
            db.query(logica.FtthDispositivo)
            .filter(
                logica.FtthDispositivo.elemento_id == elem_id,
                logica.FtthDispositivo.tipo == "splitter",
            )
            .count()
        )
        serie_auto = f"Splitter {total_splitters + 1}"

    es_ac = str((props or {}).get("clase") or "").strip().upper() == "AC" or bool((props or {}).get("cliente"))
    props_instancia = {
        "implantado": True,
        "cliente": bool(es_ac),
        "clase": "AC" if es_ac else "AF",
    }

    dispositivo = logica.FtthDispositivo(
        proyecto_id=elemento.proyecto_id,
        elemento_id=elem_id,
        bandeja_id=bandeja_id,
        tipo_id=payload.tipo_id,
        tipo=tipo,
        serie=serie_auto,
        division=division,
        puertos_in=entradas,
        puertos_out=salidas,
        atenuacion_db=atenuacion,
        estado=(payload.estado or "operativo"),
        observaciones=None,
        propiedades=props_instancia,
    )
    db.add(dispositivo)
    db.flush()

    conector = payload.tipo_conector or props.get("tipo_conector")
    creados = {"IN": 0, "OUT": 0, "BIDI": 0}
    puertos: List[Dict[str, Any]] = []

    def _puerto(direccion: str, numero: int, etiqueta: Optional[str] = None, conector_override: Optional[str] = None) -> None:
        c = conector_override or conector
        lbl = etiqueta or f"{direccion}-{numero}"
        db.add(
            logica.FtthPuerto(
                proyecto_id=elemento.proyecto_id,
                dispositivo_id=dispositivo.id,
                elemento_id=elem_id,
                direccion=direccion,
                puerto_no=numero,
                tipo_conector=c,
                estado="libre",
                etiqueta=lbl,
            )
        )
        creados[direccion] += 1
        puertos.append({
            "direccion": direccion,
            "puerto_no": numero,
            "etiqueta": lbl,
            "tipo_conector": c,
            "estado": "libre",
        })

    if tipo == "splitter":
        for i in range(1, (entradas or 0) + 1):
            _puerto("IN", i, f"IN {i}")
        for i in range(1, (salidas or 0) + 1):
            _puerto("OUT", i, f"OUT {i}")
    elif tipo == "olt":
        if props and any(k in props for k in ("puertos_pon", "puertos_sfp", "puertos_rj45_datos", "slots_detalle")):
            cant_pon = int(props.get("puertos_pon") or salidas or 8)
            cant_sfp = int(props.get("puertos_sfp") if props.get("puertos_sfp") is not None else 2)
            cant_rj45 = int(props.get("puertos_rj45_datos") if props.get("puertos_rj45_datos") is not None else 0)
            tiene_mgmt = bool(props.get("puerto_mgmt", True))
            tiene_console = bool(props.get("puerto_console", True))

            p_no = 1
            for i in range(1, cant_pon + 1):
                _puerto("OUT", p_no, f"PON {i}", "SC/UPC")
                p_no += 1
            for i in range(1, cant_sfp + 1):
                _puerto("OUT", p_no, f"SFP {i}", "SFP")
                p_no += 1
            for i in range(1, cant_rj45 + 1):
                _puerto("OUT", p_no, f"RJ45 {i}", "RJ45")
                p_no += 1
            if tiene_mgmt:
                _puerto("OUT", p_no, "RJ45 MGMT", "RJ45")
                p_no += 1
            if tiene_console:
                _puerto("OUT", p_no, "RJ45 CONSOLE", "RJ45")
                p_no += 1
        else:
            for i in range(1, (salidas or 8) + 1):
                _puerto("OUT", i, f"PON {i}", "SC/UPC")
            for i in range(1, 3):
                _puerto("OUT", (salidas or 8) + i, f"SFP {i}", "SFP")
    else:
        for i in range(1, (salidas or 0) + 1):
            _puerto("BIDI", i)

    db.commit()
    db.refresh(dispositivo)

    return {
        "id": dispositivo.id,
        "elemento_id": elem_id,
        "tipo": dispositivo.tipo,
        "division": dispositivo.division,
        "puertos_in": dispositivo.puertos_in,
        "puertos_out": dispositivo.puertos_out,
        "atenuacion_db": dispositivo.atenuacion_db,
        "bandeja_id": dispositivo.bandeja_id,
        "estado": dispositivo.estado,
        "puertos_creados": creados,
        "puertos": puertos,
        "advertencias": advertencias,
    }


@router.get("/elementos/{elem_id}/puertos", summary="Listar los puertos de un nodo")
def listar_puertos(
    elem_id: int,
    estado: Optional[str] = None,
    direccion: Optional[str] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    elemento = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == elem_id).first()
    if not elemento:
        raise HTTPException(404, f"El elemento #{elem_id} no existe.")

    consulta = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.elemento_id == elem_id)
    if estado:
        consulta = consulta.filter(logica.FtthPuerto.estado == estado.strip().lower())
    if direccion:
        consulta = consulta.filter(logica.FtthPuerto.direccion == direccion.strip().upper())
    filas = consulta.order_by(logica.FtthPuerto.dispositivo_id, logica.FtthPuerto.direccion, logica.FtthPuerto.puerto_no).all()

    libres = sum(1 for p in filas if p.estado == "libre")
    return {
        "elemento_id": elem_id,
        "categoria": elemento.categoria,
        "total": len(filas),
        "libres": libres,
        "ocupados": len(filas) - libres,
        "puertos": [
            {
                "id": p.id,
                "dispositivo_id": p.dispositivo_id,
                "direccion": p.direccion,
                "puerto_no": p.puerto_no,
                "etiqueta": f"{p.direccion}-{p.puerto_no}",
                "tipo_conector": p.tipo_conector,
                "estado": p.estado,
            }
            for p in filas
        ],
    }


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
LADO_ENTRADA = "entrada"
LADO_SALIDA = "salida"
LADO_AMBOS = "ambos"


def _lado_de_cable(accion, extremo) -> str:
    """Lado del diagrama para un cable pendiente de meter (entrada/salida/ambos)."""
    if accion == ACCION_DIVIDIR:
        return LADO_AMBOS
    return LADO_ENTRADA if str(extremo or "").upper() == "B" else LADO_SALIDA


def _lado_guardado(props_inst, extremo) -> str:
    """
    Lado (entrada/salida) ELEGIDO por el usuario para ese extremo del cable.

    A/B es solo la nomenclatura física de la punta; la DIRECCIÓN (entrada o
    salida) la decide el usuario y se guarda en `propiedades_instancia.lado_A` /
    `lado_B`. Si aún no la ha elegido, se mantiene el comportamiento de siempre
    (B→entrada, A→salida) para no cambiar los cables ya guardados.
    """
    v = str((props_inst or {}).get("lado_" + str(extremo).upper()) or "").strip().lower()
    if v in (LADO_ENTRADA, LADO_SALIDA):
        return v
    return LADO_ENTRADA if str(extremo).upper() == "B" else LADO_SALIDA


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


def _decision_division(cable, elem_id, poste_id, ids) -> tuple:
    """
    (accion, extremo) para el poste de esta caja, o (None, None) si ese poste no
    es parte de la ruta del cable o si la caja o su poste YA es uno de sus extremos.
    """
    ext_a = logica._to_int(cable.extremo_A_id)
    ext_b = logica._to_int(cable.extremo_B_id)
    if ext_a == elem_id or ext_b == elem_id:
        return None, None
    if poste_id and (ext_a == poste_id or ext_b == poste_id):
        return None, None
    if not ids or poste_id not in ids:
        return None, None
    pos = ids.index(poste_id)
    es_primero, es_ultimo = pos == 0, pos == len(ids) - 1
    if es_primero and ext_a is None:
        return ACCION_ASIGNAR, "A"
    if es_ultimo and ext_b is None:
        return ACCION_ASIGNAR, "B"
    return ACCION_DIVIDIR, None


def _cables_divisibles(db: Session, elemento) -> List[Dict[str, Any]]:
    """
    Cables que pasan por el poste de esta caja y qué se puede hacer con ellos:
    lo pinta el diagrama (botón «Dividir cable aquí» / «Anclar extremo a esta
    caja»). El frontend NO decide nada: solo muestra lo que diga el backend.
    """
    poste_id = logica._to_int(elemento.poste_ref_id)
    if not poste_id:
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
        accion, extremo = _decision_division(cable, elemento.id, poste_id, ids)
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
            "poste_id": poste_id,
            "posicion": ids.index(poste_id),     # 0-based, en orden de recorrido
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


@router.get("/elementos/{elem_id}/nodo", summary="DTO del diagrama de un nodo (bandejas, dispositivos, puertos, hilos)")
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
            "estado": (elemento.propiedades_instancia or {}).get("estado") or "Activo",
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

    consulta = db.query(logica.FtthFibraExtremo).filter(
        logica.FtthFibraExtremo.nodo_id == elemento.id
    )
    if ids_fibras:
        consulta = consulta.filter(logica.FtthFibraExtremo.fibra_id.in_(ids_fibras))
    anclados = consulta.all()
    esta_anclado_extremo = (cable.extremo_A_id == elemento.id) or (cable.extremo_B_id == elemento.id)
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
    if cable.extremo_A_id == elemento.id:
        cable.extremo_A_id = None
        props["lado_A"] = None
    if cable.extremo_B_id == elemento.id:
        cable.extremo_B_id = None
        props["lado_B"] = None
    cable.propiedades_instancia = props

    db.commit()
    return resumen


@router.delete(
    "/elementos/{elem_id}/bandejas/{bandeja_id}",
    summary="Quitar una bandeja del nodo (sus aparatos quedan sin bandeja)",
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


# ═════════════════════════════════════════════════════════════════════════════
# F4 — Endpoints CRUD de Empalmes y Fusiones Manuales (Hilos ↔ Hilos / Puertos)
# ═════════════════════════════════════════════════════════════════════════════

class EmpalmeCreate(BaseModel):
    fibra_a_id: Optional[int] = None
    extremo_a: Optional[str] = "entrada"
    fibra_b_id: Optional[int] = None
    extremo_b: Optional[str] = "salida"
    puerto_id: Optional[int] = None
    puerto_origen_id: Optional[int] = None
    bandeja_id: Optional[int] = None
    slot: Optional[int] = None
    tipo: Optional[str] = "paso"
    etiqueta: Optional[str] = None
    propiedades: Optional[Dict[str, Any]] = None


class EmpalmeUpdate(BaseModel):
    bandeja_id: Optional[int] = None
    slot: Optional[int] = None
    extremo_a: Optional[str] = None
    fibra_b_id: Optional[int] = None
    extremo_b: Optional[str] = None
    puerto_id: Optional[int] = None
    tipo: Optional[str] = None
    etiqueta: Optional[str] = None
    propiedades: Optional[Dict[str, Any]] = None


class FusionItem(BaseModel):
    strandId: int
    portId: Union[int, str]
    waypoints: Optional[List[Dict[str, float]]] = None


class FusionesSync(BaseModel):
    fusiones: List[FusionItem] = []


def _es_splitter_ac(dispositivo, db: Session) -> bool:
    """Devuelve True si el dispositivo es un splitter de clientes (AC)."""
    if not dispositivo or str(dispositivo.tipo or "").lower() != "splitter":
        return False
    props_inst = dict(getattr(dispositivo, "propiedades", None) or {})
    if "cliente" in props_inst and props_inst["cliente"] is not None:
        return bool(props_inst["cliente"])
    if "clase" in props_inst and props_inst["clase"]:
        return str(props_inst["clase"]).strip().upper() == "AC"
    if not dispositivo.tipo_id:
        return False
    plantilla = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == dispositivo.tipo_id).first()
    props = dict(getattr(plantilla, "propiedades", None) or {})
    return str(props.get("clase") or "").strip().upper() == "AC" or bool(props.get("cliente"))


def _puerto_esta_bloqueado(puerto) -> bool:
    """Devuelve True si el puerto tiene la marca bloqueado=True en sus propiedades."""
    if not puerto:
        return False
    props = dict(getattr(puerto, "propiedades", None) or {})
    return bool(props.get("bloqueado", False))


@router.post("/elementos/{elem_id}/empalmes", summary="Crear un empalme manual (hilo↔hilo o hilo↔puerto)")
def crear_empalme_manual(
    elem_id: int, payload: EmpalmeCreate, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)

    # Caso Jumper Puerto <-> Puerto
    if payload.puerto_origen_id and payload.puerto_id:
        p_origen = int(payload.puerto_origen_id)
        p_destino = int(payload.puerto_id)
        p1 = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == p_origen).first()
        p2 = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == p_destino).first()
        if _puerto_esta_bloqueado(p1) or _puerto_esta_bloqueado(p2):
            raise HTTPException(400, "No se puede conectar un puerto que está marcado como Bloqueado.")
        if p1 and p2:
            d1 = db.query(logica.FtthDispositivo).filter(logica.FtthDispositivo.id == p1.dispositivo_id).first()
            d2 = db.query(logica.FtthDispositivo).filter(logica.FtthDispositivo.id == p2.dispositivo_id).first()
            if d1 and d2 and str(d1.tipo or "").lower() == "splitter" and str(d2.tipo or "").lower() == "splitter":
                dir1 = str(p1.direccion or "").upper()
                dir2 = str(p2.direccion or "").upper()
                if dir1 == dir2:
                    raise HTTPException(400, "Entre splitters solo se puede conectar una salida (OUT) con una entrada (IN).")
                p_out = p1 if dir1 == "OUT" else p2
                d_out = d1 if dir1 == "OUT" else d2
                if _es_splitter_ac(d_out, db):
                    raise HTTPException(
                        400,
                        "No se puede conectar la salida (OUT) de un Splitter de Cliente (AC) hacia otro splitter. "
                        "De un Splitter AC solo se conectan acometidas de clientes; usa un Splitter AF para alimentar otro splitter."
                    )
        nuevo_jumper = logica.FtthEmpalme(
            proyecto_id=caja.proyecto_id,
            nodo_id=elem_id,
            fibra_a_id=-p_origen,
            puerto_id=p_destino,
            tipo="jumper",
            extremo_a="entrada",
            extremo_b="salida",
            etiqueta=payload.etiqueta or "Jumper",
            propiedades=payload.propiedades or {"puerto_origen_id": p_origen, "puerto_destino_id": p_destino, "tipo_enlace": "jumper"}
        )
        db.add(nuevo_jumper)
        db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id.in_([p_origen, p_destino])).update({"estado": "ocupado"}, synchronize_session=False)
        db.commit()
        db.refresh(nuevo_jumper)
        return {"status": "ok", "empalme_id": nuevo_jumper.id, "tipo": "jumper"}

    if payload.fibra_a_id is None:
        raise HTTPException(400, "Se requiere `fibra_a_id` o `puerto_origen_id` para crear la conexión.")

    fibra_a = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == payload.fibra_a_id).first()
    if not fibra_a:
        raise HTTPException(404, f"La fibra #{payload.fibra_a_id} no existe.")

    extremo_a = (payload.extremo_a or "entrada").strip().lower()
    extremo_b = (payload.extremo_b or "salida").strip().lower() if payload.fibra_b_id else None

    # Validar anti-autoconexión en el mismo extremo
    if payload.fibra_b_id and payload.fibra_b_id == payload.fibra_a_id:
        if extremo_a == extremo_b:
            raise HTTPException(400, "Un hilo no puede empalmarse consigo mismo en el mismo extremo.")

    fibra_b = None
    if payload.fibra_b_id:
        fibra_b = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == payload.fibra_b_id).first()
        if not fibra_b:
            raise HTTPException(404, f"La fibra B #{payload.fibra_b_id} no existe.")

    puerto = None
    if payload.puerto_id:
        puerto = db.query(logica.FtthPuerto).filter(
            logica.FtthPuerto.id == payload.puerto_id,
            logica.FtthPuerto.elemento_id == elem_id
        ).first()
        if not puerto:
            raise HTTPException(404, f"El puerto #{payload.puerto_id} no pertenece al nodo #{elem_id}.")
        if _puerto_esta_bloqueado(puerto):
            raise HTTPException(400, f"El puerto #{puerto.puerto_no} está marcado como Bloqueado y no admite conexiones.")
        disp_puerto = db.query(logica.FtthDispositivo).filter(logica.FtthDispositivo.id == puerto.dispositivo_id).first()
        if disp_puerto and _es_splitter_ac(disp_puerto, db) and str(puerto.direccion or "").upper() == "OUT":
            raise HTTPException(
                400,
                "Las salidas (OUT) de un Splitter de Cliente (AC) son exclusivas para conectar clientes. "
                "No se pueden fusionar con hilos de cables de red; utiliza un Splitter AF para fusionar con hilos o splitters."
            )

    # Unicidad estricta 1 a 1 por extremo en este nodo
    existente_a = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.nodo_id == elem_id,
        or_(
            and_(logica.FtthEmpalme.fibra_a_id == payload.fibra_a_id, logica.FtthEmpalme.extremo_a == extremo_a),
            and_(logica.FtthEmpalme.fibra_b_id == payload.fibra_a_id, logica.FtthEmpalme.extremo_b == extremo_a),
        )
    ).first()
    if existente_a:
        raise HTTPException(400, f"El hilo #{payload.fibra_a_id} ({extremo_a}) ya tiene un empalme activo en este nodo (id #{existente_a.id}).")

    if payload.fibra_b_id:
        existente_b = db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elem_id,
            or_(
                and_(logica.FtthEmpalme.fibra_a_id == payload.fibra_b_id, logica.FtthEmpalme.extremo_a == extremo_b),
                and_(logica.FtthEmpalme.fibra_b_id == payload.fibra_b_id, logica.FtthEmpalme.extremo_b == extremo_b),
            )
        ).first()
        if existente_b:
            raise HTTPException(400, f"El hilo B #{payload.fibra_b_id} ({extremo_b}) ya está ocupado en otro empalme (id #{existente_b.id}).")

    if payload.puerto_id:
        existente_p = db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elem_id,
            logica.FtthEmpalme.puerto_id == payload.puerto_id
        ).first()
        if existente_p:
            raise HTTPException(400, f"El puerto #{payload.puerto_id} ya está conectado al empalme #{existente_p.id}.")

    # Bandeja y slot
    bandeja_id = payload.bandeja_id
    slot = payload.slot
    if bandeja_id:
        bandeja = db.query(logica.FtthBandeja).filter(
            logica.FtthBandeja.id == bandeja_id,
            logica.FtthBandeja.elemento_id == elem_id
        ).first()
        if not bandeja:
            raise HTTPException(404, f"La bandeja #{bandeja_id} no pertenece al nodo #{elem_id}.")
        if slot is not None:
            if slot < 1 or slot > (bandeja.slots or 12):
                raise HTTPException(400, f"El slot {slot} está fuera del rango de la bandeja (1..{bandeja.slots}).")
            ocupado_slot = db.query(logica.FtthEmpalme).filter(
                logica.FtthEmpalme.bandeja_id == bandeja_id,
                logica.FtthEmpalme.slot == slot
            ).first()
            if ocupado_slot:
                raise HTTPException(400, f"El slot {slot} de la bandeja #{bandeja_id} ya está ocupado.")
    else:
        bandeja, slot = _bandeja_para_empalmes(db, caja, 1)
        bandeja_id = bandeja.id

    tipo = payload.tipo or ("paso" if payload.fibra_b_id else ("conector" if payload.puerto_id else "sangrado"))

    nuevo = logica.FtthEmpalme(
        proyecto_id=caja.proyecto_id,
        nodo_id=elem_id,
        bandeja_id=bandeja_id,
        slot=slot,
        fibra_a_id=payload.fibra_a_id,
        extremo_a=extremo_a,
        fibra_b_id=payload.fibra_b_id,
        extremo_b=extremo_b,
        puerto_id=payload.puerto_id,
        tipo=tipo,
        etiqueta=payload.etiqueta,
        propiedades=payload.propiedades or {},
    )
    db.add(nuevo)

    fibra_a.estado = "empalmado" if payload.fibra_b_id else ("conectado" if payload.puerto_id else "reservado")
    if fibra_b:
        fibra_b.estado = "empalmado"
    if puerto:
        puerto.estado = "ocupado"

    db.commit()
    db.refresh(nuevo)

    return {
        "id": nuevo.id,
        "nodo_id": nuevo.nodo_id,
        "bandeja_id": nuevo.bandeja_id,
        "slot": nuevo.slot,
        "fibra_a_id": nuevo.fibra_a_id,
        "extremo_a": nuevo.extremo_a,
        "fibra_b_id": nuevo.fibra_b_id,
        "extremo_b": nuevo.extremo_b,
        "puerto_id": nuevo.puerto_id,
        "tipo": nuevo.tipo,
        "etiqueta": nuevo.etiqueta,
        "propiedades": nuevo.propiedades or {},
    }


@router.put("/elementos/{elem_id}/empalmes/{empalme_id}", summary="Modificar o reubicar slot de un empalme")
def actualizar_empalme(
    elem_id: int, empalme_id: int, payload: EmpalmeUpdate, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)

    empalme = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.id == empalme_id,
        logica.FtthEmpalme.nodo_id == elem_id
    ).first()
    if not empalme:
        raise HTTPException(404, f"El empalme #{empalme_id} no existe en el nodo #{elem_id}.")

    # Validación de reubicación de slot con la misma rigurosidad
    bandeja_id = payload.bandeja_id if payload.bandeja_id is not None else empalme.bandeja_id
    slot = payload.slot if payload.slot is not None else empalme.slot

    if payload.bandeja_id is not None or payload.slot is not None:
        if bandeja_id:
            bandeja = db.query(logica.FtthBandeja).filter(
                logica.FtthBandeja.id == bandeja_id,
                logica.FtthBandeja.elemento_id == elem_id
            ).first()
            if not bandeja:
                raise HTTPException(404, f"La bandeja #{bandeja_id} no pertenece al nodo #{elem_id}.")
            if slot is not None:
                if slot < 1 or slot > (bandeja.slots or 12):
                    raise HTTPException(400, f"El slot {slot} está fuera del rango de la bandeja (1..{bandeja.slots}).")
                # Verificar ocupación por OTRO empalme
                ocupado = db.query(logica.FtthEmpalme).filter(
                    logica.FtthEmpalme.bandeja_id == bandeja_id,
                    logica.FtthEmpalme.slot == slot,
                    logica.FtthEmpalme.id != empalme_id
                ).first()
                if ocupado:
                    raise HTTPException(400, f"El slot {slot} de la bandeja #{bandeja_id} ya está ocupado por el empalme #{ocupado.id}.")

        empalme.bandeja_id = bandeja_id
        empalme.slot = slot

    if payload.tipo:
        empalme.tipo = payload.tipo
    if payload.extremo_a is not None:
        empalme.extremo_a = payload.extremo_a
    if payload.extremo_b is not None:
        empalme.extremo_b = payload.extremo_b
    if payload.etiqueta is not None:
        empalme.etiqueta = payload.etiqueta
    if payload.propiedades is not None:
        from sqlalchemy.orm.attributes import flag_modified
        props = dict(empalme.propiedades or {})
        props.update(payload.propiedades)
        empalme.propiedades = props
        flag_modified(empalme, "propiedades")

    db.commit()
    db.refresh(empalme)

    return {
        "id": empalme.id,
        "bandeja_id": empalme.bandeja_id,
        "slot": empalme.slot,
        "fibra_a_id": empalme.fibra_a_id,
        "extremo_a": empalme.extremo_a,
        "fibra_b_id": empalme.fibra_b_id,
        "extremo_b": empalme.extremo_b,
        "puerto_id": empalme.puerto_id,
        "tipo": empalme.tipo,
        "propiedades": empalme.propiedades or {},
    }


@router.delete("/elementos/{elem_id}/empalmes/{empalme_id}", summary="Eliminar un empalme y liberar sus hilos/puerto")
def eliminar_empalme(
    elem_id: int, empalme_id: int, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)

    empalme = db.query(logica.FtthEmpalme).filter(
        logica.FtthEmpalme.id == empalme_id,
        logica.FtthEmpalme.nodo_id == elem_id
    ).first()
    if not empalme:
        raise HTTPException(404, f"El empalme #{empalme_id} no existe en el nodo #{elem_id}.")

    # Liberar fibra A
    fibra_a = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == empalme.fibra_a_id).first()
    if fibra_a:
        fibra_a.estado = "libre"

    # Liberar fibra B si existía
    if empalme.fibra_b_id:
        fibra_b = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == empalme.fibra_b_id).first()
        if fibra_b:
            fibra_b.estado = "libre"

    # Liberar puerto si existía
    if empalme.puerto_id:
        puerto = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == empalme.puerto_id).first()
        if puerto:
            puerto.estado = "libre"

    db.delete(empalme)
    db.commit()

    return {
        "status": "ok",
        "empalme_id": empalme_id,
        "nodo_id": elem_id,
        "mensaje": "Empalme eliminado y extremos liberados."
    }


@router.put("/elementos/{elem_id}/empalmes/fusiones", summary="Sincronizar masivamente las fusiones del diagrama (con waypoints)")
def sincronizar_fusiones_diagrama(
    elem_id: int, payload: FusionesSync, db: Session = Depends(get_db)
) -> Dict[str, Any]:
    caja = _nodo_para_conmutar(elem_id, db)

    # Actualizar o insertar las fusiones recibidas
    procesadas = 0
    for item in payload.fusiones:
        strand_id = item.strandId
        port_val = str(item.portId).strip()
        port_num = int(port_val) if port_val.isdigit() else None

        # Si el puerto viene como 'IN-1' o id
        puerto_id = port_num
        if puerto_id is None and port_val.upper() in ("IN", "IN-1"):
            p_in = db.query(logica.FtthPuerto).filter(
                logica.FtthPuerto.elemento_id == elem_id,
                logica.FtthPuerto.direccion == "IN"
            ).first()
            if p_in:
                puerto_id = p_in.id

        emp = db.query(logica.FtthEmpalme).filter(
            logica.FtthEmpalme.nodo_id == elem_id,
            logica.FtthEmpalme.fibra_a_id == strand_id
        ).first()

        props = {"waypoints": item.waypoints or []}

        if emp:
            emp.puerto_id = puerto_id
            emp.propiedades = props
            emp.tipo = "conector" if puerto_id else emp.tipo
        else:
            bandeja, slot = _bandeja_para_empalmes(db, caja, 1)
            emp = logica.FtthEmpalme(
                proyecto_id=caja.proyecto_id,
                nodo_id=elem_id,
                bandeja_id=bandeja.id,
                slot=slot,
                fibra_a_id=strand_id,
                extremo_a="entrada",
                puerto_id=puerto_id,
                tipo="conector" if puerto_id else "sangrado",
                propiedades=props,
            )
            db.add(emp)

        fibra = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == strand_id).first()
        if fibra:
            fibra.estado = "conectado" if puerto_id else "reservado"

        if puerto_id:
            puerto = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == puerto_id).first()
            if puerto:
                puerto.estado = "ocupado"

        procesadas += 1

    db.commit()
    return {
        "status": "ok",
        "nodo_id": elem_id,
        "fusiones_sincronizadas": procesadas
    }


# ═════════════════════════════════════════════════════════════════════════════
# Trazabilidad Óptica (Iluminar)
# ═════════════════════════════════════════════════════════════════════════════

@router.get("/fibras/{fibra_id}/traza", summary="Obtener la traza óptica de una fibra y ramificaciones")
def traza_fibra(fibra_id: int, db: Session = Depends(get_db)) -> Dict[str, Any]:
    fibra = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fibra_id).first()
    if not fibra:
        raise HTTPException(404, f"La fibra #{fibra_id} no existe.")

    cable = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == fibra.elemento_id).first()

    empalmes = db.query(logica.FtthEmpalme).filter(
        or_(
            logica.FtthEmpalme.fibra_a_id == fibra_id,
            logica.FtthEmpalme.fibra_b_id == fibra_id,
        )
    ).all()

    ramifica_a = []
    pasos = []

    for emp in empalmes:
        paso_info = {
            "empalme_id": emp.id,
            "nodo_id": emp.nodo_id,
            "tipo": emp.tipo,
            "slot": emp.slot,
            "extremo_a": getattr(emp, "extremo_a", None),
            "extremo_b": getattr(emp, "extremo_b", None),
        }

        if emp.puerto_id:
            puerto = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == emp.puerto_id).first()
            if puerto:
                paso_info["puerto"] = {
                    "id": puerto.id,
                    "etiqueta": puerto.etiqueta,
                    "direccion": puerto.direccion,
                    "dispositivo_id": puerto.dispositivo_id,
                }
                if (puerto.direccion or "").upper() == "IN":
                    puertos_out = db.query(logica.FtthPuerto).filter(
                        logica.FtthPuerto.dispositivo_id == puerto.dispositivo_id,
                        logica.FtthPuerto.direccion == "OUT"
                    ).order_by(logica.FtthPuerto.puerto_no).all()

                    for p_out in puertos_out:
                        emp_out = db.query(logica.FtthEmpalme).filter(
                            logica.FtthEmpalme.puerto_id == p_out.id
                        ).first()
                        target_fid = None
                        if emp_out:
                            target_fid = emp_out.fibra_a_id if emp_out.fibra_a_id != fibra_id else emp_out.fibra_b_id
                        ramifica_a.append({
                            "puerto_id": p_out.id,
                            "puerto_no": p_out.puerto_no,
                            "etiqueta": p_out.etiqueta,
                            "fibra_id": target_fid
                        })
        else:
            otro_hilo_id = emp.fibra_b_id if emp.fibra_a_id == fibra_id else emp.fibra_a_id
            paso_info["conectado_a_fibra_id"] = otro_hilo_id

        pasos.append(paso_info)

    return {
        "fibra_id": fibra.id,
        "cable_id": cable.id if cable else None,
        "cable_nombre": cable.nombre if cable else None,
        "hilo_global_no": fibra.hilo_global_no,
        "hilo_no_en_tubo": fibra.hilo_no_en_tubo,
        "color": fibra.color,
        "color_hex": fibra.color_hex,
        "estado": fibra.estado,
        "pasos": pasos,
        "ramifica_a": ramifica_a if ramifica_a else None,
    }

@router.post("/elementos/{elem_id}/conexiones-sincronizar", summary="Sincronizar en bloque todas las conexiones de un contenedor/armario")
def sincronizar_conexiones_nodo(elem_id: int, payload: Dict[str, Any], db: Session = Depends(get_db)):
    from app.config import POP_V25_ENABLED
    if not POP_V25_ENABLED:
        raise HTTPException(
            status_code=410,
            detail="El endpoint de sincronización masiva del puente v25 está desactivado (POP_V25_ENABLED=False). Usa la API nativa de conexiones."
        )
    caja = _nodo_para_conmutar(elem_id, db)
    base_revision = payload.get("base_revision")
    if base_revision is not None and int(base_revision) != int(getattr(caja, "revision", 0) or 0):
        raise HTTPException(
            status_code=409,
            detail=f"Conflicto de revisión: el contenedor está en revisión {getattr(caja, 'revision', 0)} y se envió {base_revision}."
        )
    lista = payload.get("conexiones") or []

    # Resolución de extremos (el frontend manda IDs reales y, si no, la
    # etiqueta que pinta el HTML v25: «PON 1», «SFP+ 1», «OUT 2», «Hilo 7»…).
    def _digits(valor: Any) -> int:
        digitos = "".join([c for c in str(valor or "") if c.isdigit()])
        return int(digitos) if digitos else 0

    def _resolver_puerto(equipo_id: int, texto: Any):
        """Puerto real del equipo a partir de la etiqueta que pinta el v25."""
        consulta = db.query(logica.FtthPuerto).filter(
            logica.FtthPuerto.dispositivo_id == int(equipo_id)
        )
        etiqueta = str(texto or "").strip()
        if etiqueta:
            fila = consulta.filter(logica.FtthPuerto.etiqueta == etiqueta).first()
            if fila:
                return fila
            partes = etiqueta.upper().replace("-", " ").replace("_", " ").split()
            if len(partes) == 2 and partes[1].isdigit():
                fila = consulta.filter(
                    logica.FtthPuerto.direccion == partes[0],
                    logica.FtthPuerto.puerto_no == int(partes[1]),
                ).first()
                if fila:
                    return fila
        numero = _digits(texto)
        if numero and not any(caracter.isalpha() for caracter in etiqueta):
            return consulta.filter(logica.FtthPuerto.puerto_no == numero).first()
        return None

    def _resolver_fibra(cable_id: int, texto: Any):
        """Hilo real del cable a partir de «Hilo N» (por número global o posición)."""
        numero = _digits(texto)
        if not numero:
            return None
        filas = (
            db.query(logica.FtthCableFibra)
            .filter(logica.FtthCableFibra.elemento_id == int(cable_id))
            .order_by(logica.FtthCableFibra.hilo_global_no, logica.FtthCableFibra.id)
            .all()
        )
        if not filas:
            return None
        for fila in filas:
            if fila.hilo_global_no == numero:
                return fila
        if 1 <= numero <= len(filas):
            return filas[numero - 1]
        return next((f for f in filas if f.hilo_no_en_tubo == numero), None)

    # 0. Resolver TODAS las conexiones antes de tocar nada: si alguna no existe
    #    en Map OLT se rechaza el guardado SIN borrar las conexiones anteriores.
    #    (Antes se borraban primero y las que no se resolvían se perdían en
    #    silencio: el frontend mostraba «guardado» con guardadas = 0.)
    resueltas: List[Dict[str, Any]] = []
    omitidas: List[str] = []

    for indice, item in enumerate(lista, start=1):
        f = item.get("from") or {}
        t = item.get("to") or {}
        from_type = str(item.get("fromType") or f.get("type") or "").upper()
        to_type = str(item.get("toType") or t.get("type") or "").upper()
        from_eq = item.get("fromEqId") or f.get("eqId")
        to_eq = item.get("toEqId") or t.get("eqId")
        from_port = item.get("fromPort") if item.get("fromPort") is not None else f.get("port")
        to_port = item.get("toPort") if item.get("toPort") is not None else t.get("port")

        port_a = f.get("mapoltPortId") or item.get("fromPortId")
        port_b = t.get("mapoltPortId") or item.get("toPortId")
        fibra_a = f.get("mapoltFibraId") or item.get("fromFibraId")
        fibra_b = t.get("mapoltFibraId") or item.get("toFibraId")

        # Fallbacks por etiqueta cuando el cliente no mandó el ID directo.
        if not port_a and from_eq and from_type != "CABLE":
            fila = _resolver_puerto(int(from_eq), from_port)
            port_a = fila.id if fila else None
        if not port_b and to_eq and to_type != "CABLE":
            fila = _resolver_puerto(int(to_eq), to_port)
            port_b = fila.id if fila else None
        if not fibra_a and from_eq and from_type == "CABLE":
            fila = _resolver_fibra(int(from_eq), from_port)
            fibra_a = fila.id if fila else None
        if not fibra_b and to_eq and to_type == "CABLE":
            fila = _resolver_fibra(int(to_eq), to_port)
            fibra_b = fila.id if fila else None

        # Los IDs recibidos tienen que existir de verdad en la base.
        puerto_a = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == int(port_a)).first() if port_a else None
        puerto_b = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.id == int(port_b)).first() if port_b else None
        fibra_a_fila = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == int(fibra_a)).first() if fibra_a else None
        fibra_b_fila = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == int(fibra_b)).first() if fibra_b else None

        if port_a and not puerto_a:
            omitidas.append(f"#{indice}: el puerto {from_port or port_a} no existe en Map OLT.")
            continue
        if port_b and not puerto_b:
            omitidas.append(f"#{indice}: el puerto {to_port or port_b} no existe en Map OLT.")
            continue
        if fibra_a and not fibra_a_fila:
            omitidas.append(f"#{indice}: el hilo {from_port or fibra_a} no existe en Map OLT.")
            continue
        if fibra_b and not fibra_b_fila:
            omitidas.append(f"#{indice}: el hilo {to_port or fibra_b} no existe en Map OLT.")
            continue

        origen = bool(item.get("origin"))
        senal = item.get("signal") or None
        cara_a = item.get("fromFace") or f.get("face")
        cara_b = item.get("toFace") or t.get("face")

        if puerto_a and puerto_b:
            resueltas.append({
                "tipo": "jumper",
                "puerto_a": int(puerto_a.id),
                "puerto_b": int(puerto_b.id),
                "cara_a": cara_a,
                "cara_b": cara_b,
                "from_type": from_type,
                "to_type": to_type,
                "origen": origen,
                "senal": senal,
            })
        elif (fibra_a_fila and puerto_b) or (fibra_b_fila and puerto_a):
            desde_fibra = fibra_a_fila is not None
            fibra_fila = fibra_a_fila or fibra_b_fila
            puerto_fila = puerto_b or puerto_a
            resueltas.append({
                "tipo": "conector",
                "fibra": int(fibra_fila.id),
                "puerto": int(puerto_fila.id),
                "extremo": ((f.get("mapoltExtremo") if desde_fibra else t.get("mapoltExtremo"))
                            or "B"),
                "desde_fibra": desde_fibra,
                "cara_a": cara_a,
                "cara_b": cara_b,
                "from_type": from_type,
                "to_type": to_type,
                "origen": origen,
                "senal": senal,
            })
        elif fibra_a_fila and fibra_b_fila:
            resueltas.append({
                "tipo": "fusion",
                "fibra_a": int(fibra_a_fila.id),
                "fibra_b": int(fibra_b_fila.id),
                "extremo_a": f.get("mapoltExtremo") or "entrada",
                "extremo_b": t.get("mapoltExtremo") or "salida",
                "origen": origen,
                "senal": senal,
            })
        else:
            omitidas.append(
                f"#{indice}: no se pudo identificar el extremo "
                f"({from_type or '?'} {from_port or '?'} → {to_type or '?'} {to_port or '?'})."
            )

    if omitidas:
        detalle = " | ".join(omitidas[:8])
        if len(omitidas) > 8:
            detalle += f" | (+{len(omitidas) - 8} más)"
        raise HTTPException(
            400,
            f"No se guardó nada: {len(omitidas)} conexión(es) no existen en Map OLT. {detalle}",
        )

    # 1. Liberar las conexiones y las fibras previas del nodo (ya está todo
    #    resuelto: aquí no se puede perder ninguna conexión).
    empalmes_previos = db.query(logica.FtthEmpalme).filter(logica.FtthEmpalme.nodo_id == elem_id).all()
    fibras_previas = set()
    for emp in empalmes_previos:
        if emp.fibra_a_id and emp.fibra_a_id > 0:
            fibras_previas.add(emp.fibra_a_id)
        if emp.fibra_b_id and emp.fibra_b_id > 0:
            fibras_previas.add(emp.fibra_b_id)
        db.delete(emp)
    db.flush()

    for fid in fibras_previas:
        f_rec = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fid).first()
        if f_rec and f_rec.estado == "ocupado":
            f_rec.estado = "libre"

    # 2. Crear las conexiones resueltas
    guardados = []
    puertos_ocupados = set()
    fibras_ocupadas = set()

    for resuelta in resueltas:
        if resuelta["tipo"] == "jumper":
            p_origen = resuelta["puerto_a"]
            p_destino = resuelta["puerto_b"]
            emp = logica.FtthEmpalme(
                proyecto_id=caja.proyecto_id,
                nodo_id=elem_id,
                fibra_a_id=-p_origen,
                puerto_id=p_destino,
                tipo="jumper",
                extremo_a="entrada",
                extremo_b="salida",
                etiqueta="Jumper OLT-ODF" if resuelta["origen"] else "Jumper",
                propiedades={
                    "origen": "pop_gestor_v25",
                    "tipo_enlace": "jumper",
                    "puerto_origen_id": p_origen,
                    "puerto_destino_id": p_destino,
                    "fromFace": resuelta["cara_a"],
                    "toFace": resuelta["cara_b"],
                    "fromType": resuelta["from_type"],
                    "toType": resuelta["to_type"],
                    "isOrigin": resuelta["origen"],
                    "signal": resuelta["senal"],
                }
            )
            db.add(emp)
            puertos_ocupados.update({p_origen, p_destino})
            guardados.append(emp)

        elif resuelta["tipo"] == "conector":
            fid = resuelta["fibra"]
            pid = resuelta["puerto"]
            emp = logica.FtthEmpalme(
                proyecto_id=caja.proyecto_id,
                nodo_id=elem_id,
                fibra_a_id=fid,
                puerto_id=pid,
                tipo="conector",
                extremo_a=resuelta["extremo"],
                extremo_b="salida",
                etiqueta="Conector ODF-Fibra",
                propiedades={
                    "origen": "pop_gestor_v25",
                    "tipo_enlace": "conector",
                    "puerto_id": pid,
                    "fibra_id": fid,
                    # Orientación real del tramo: sin ella la trazabilidad
                    # reaparecía invertida al recargar el armario.
                    "desde_fibra": resuelta["desde_fibra"],
                    "fromFace": resuelta["cara_a"],
                    "toFace": resuelta["cara_b"],
                    "fromType": resuelta["from_type"],
                    "toType": resuelta["to_type"],
                    "isOrigin": resuelta["origen"],
                    "signal": resuelta["senal"],
                }
            )
            db.add(emp)
            puertos_ocupados.add(pid)
            fibras_ocupadas.add(fid)
            guardados.append(emp)

            f_rec = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fid).first()
            if f_rec:
                f_rec.estado = "ocupado"

        elif resuelta["tipo"] == "fusion":
            fa = resuelta["fibra_a"]
            fb = resuelta["fibra_b"]
            emp = logica.FtthEmpalme(
                proyecto_id=caja.proyecto_id,
                nodo_id=elem_id,
                fibra_a_id=fa,
                fibra_b_id=fb,
                tipo="paso",
                extremo_a=resuelta["extremo_a"],
                extremo_b=resuelta["extremo_b"],
                etiqueta="Fusión Fibra-Fibra",
                propiedades={
                    "origen": "pop_gestor_v25",
                    "tipo_enlace": "fusion",
                    "isOrigin": resuelta["origen"],
                    "signal": resuelta["senal"],
                }
            )
            db.add(emp)
            fibras_ocupadas.update({fa, fb})
            guardados.append(emp)

            for fid in (fa, fb):
                f_rec = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.id == fid).first()
                if f_rec:
                    f_rec.estado = "ocupado"

    db.flush()

    # 3. Actualizar estados de puertos del nodo
    todos_puertos = db.query(logica.FtthPuerto).filter(logica.FtthPuerto.elemento_id == elem_id).all()
    for p in todos_puertos:
        nuevo_estado = "ocupado" if p.id in puertos_ocupados else "libre"
        if p.estado != nuevo_estado:
            p.estado = nuevo_estado

    # 4. Actualizar estados de fibras
    if fibras_ocupadas:
        db.query(logica.FtthCableFibra).filter(
            logica.FtthCableFibra.id.in_(list(fibras_ocupadas))
        ).update({"estado": "ocupado"}, synchronize_session=False)

    db.commit()
    return {"status": "ok", "guardadas": len(guardados), "total": len(lista)}


@router.get("/continuidad-hilo", summary="Obtener la cadena completa de cables e hilos fusionados de un hilo")
def obtener_continuidad_hilo(
    cable_id: int,
    hilo_num: int,
    nodo_origen_id: Optional[int] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from app.domain.trazabilidad_optica import trazar_continuidad_externa
    fib = (
        db.query(logica.FtthCableFibra)
        .filter(
            logica.FtthCableFibra.elemento_id == cable_id,
            logica.FtthCableFibra.hilo_global_no == hilo_num,
        )
        .first()
    )
    if not fib:
        return {"cable_ids": [cable_id], "hilos": [], "pasos": []}
    return trazar_continuidad_externa(db, fib.id, nodo_origen_id or 0)


@router.get("/traza-luz", summary="Paso de luz direccional (left=hacia la OLT, right=hacia clientes)")
def traza_luz(
    direccion: str = "right",
    fibra_id: Optional[int] = None,
    puerto_id: Optional[int] = None,
    empalme_id: Optional[int] = None,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    from app.domain.trazabilidad_optica import trazar_luz_direccional
    return trazar_luz_direccional(db, fibra_id, puerto_id, empalme_id, direccion)
