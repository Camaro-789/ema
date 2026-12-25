"""Endpoints y helpers de bandejas, dispositivos, puertos y diagrama de nodo."""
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
)
from app.api.ftth_logica_mod.cables_hilos import (
    _conteos_logicos,
    _materializar,
    _serializar_extremos,
    sincronizar_extremos_cable,
)

router = APIRouter(prefix="/api", tags=["ftth-logica"])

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

    poste_ref_id = logica._to_int(elemento.poste_ref_id)
    nodos_validos = [elemento.id] + ([poste_ref_id] if poste_ref_id else [])
    consulta = db.query(logica.FtthFibraExtremo).filter(
        logica.FtthFibraExtremo.nodo_id.in_(nodos_validos)
    )
    if ids_fibras:
        consulta = consulta.filter(logica.FtthFibraExtremo.fibra_id.in_(ids_fibras))
    anclados = consulta.all()
    esta_anclado_extremo = (cable.extremo_A_id in nodos_validos) or (cable.extremo_B_id in nodos_validos)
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
    if cable.extremo_A_id in nodos_validos:
        cable.extremo_A_id = None
        props["lado_A"] = None
        props["extremo_A_id"] = None
    if cable.extremo_B_id in nodos_validos:
        cable.extremo_B_id = None
        props["lado_B"] = None
        props["extremo_B_id"] = None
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


