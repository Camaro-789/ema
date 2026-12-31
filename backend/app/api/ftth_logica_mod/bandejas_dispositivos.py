"""Endpoints y helpers de creación de bandejas, dispositivos y listado de puertos."""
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


@router.post(
    "/elementos/{elem_id}/bandejas",
    summary="Crear una bandeja dentro de un nodo",
    dependencies=[Depends(exigir_elemento_tenant)],
)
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


@router.post(
    "/elementos/{elem_id}/dispositivos",
    summary="Instalar un dispositivo y generar sus puertos",
    dependencies=[Depends(exigir_elemento_tenant)],
)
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


@router.get(
    "/elementos/{elem_id}/puertos",
    summary="Listar los puertos de un nodo",
    dependencies=[Depends(exigir_elemento_tenant)],
)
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


