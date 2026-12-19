import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from app.database import get_db
from app.auth import usuario_actual
from app.tenant import proyecto_del_tenant, tipo_del_tenant
from app.domain import ramas
import app.models.ftth_models as models
import app.models.ftth_logica as logica
from app.models.ftth_logica import MAX_SPLITTER_ENTRADAS, MAX_SPLITTER_SALIDAS
from app.models.ftth_logica import DIVISION_RE

router = APIRouter(prefix="/api/tipos", tags=["ftth-tipos"])

class TipoBase(BaseModel):
    proyecto_id: int
    categoria: str
    nombre_id: str
    color_mapa: Optional[str] = "#3388ff"
    foto: Optional[str] = None
    observaciones: Optional[str] = None
    propiedades: Dict[str, Any] = {}

class TipoCreate(TipoBase):
    pass

class TipoResponse(TipoBase):
    id: int
    class Config:
        # Pydantic v2: 'orm_mode' fue renombrado a 'from_attributes'
        from_attributes = True


# ── Validación del catálogo ──────────────────────────────────────────────────
# Un splitter sin división no se puede materializar en el diagrama, así que se
# avisa aquí (al crear el tipo) y no más tarde, al intentar instalarlo.
# Parser compartido con la materialización (models/ftth_logica.py): una sola
# definición de "qué es una división válida" para los dos módulos. Antes cada
# uno tenía su propia copia y se desincronizaron con el sufijo "(10.7 dB)".
_DIVISION_RE = DIVISION_RE


def _entero(valor) -> Optional[int]:
    try:
        return int(float(valor))
    except (TypeError, ValueError):
        return None


def _validar_propiedades(categoria: str, propiedades: Dict[str, Any]) -> None:
    """Comprueba que un tipo de splitter trae una división utilizable."""
    if str(categoria or "").strip().lower() != "splitter":
        return
    props = propiedades or {}
    entradas = None
    salidas = None

    declarada = props.get("relacion_division") or props.get("division")
    if declarada:
        hallado = _DIVISION_RE.search(str(declarada))
        if hallado:
            entradas, salidas = int(hallado.group(1)), int(hallado.group(2))

    if entradas is None:
        entradas = _entero(props.get("entradas"))
    if salidas is None:
        salidas = _entero(props.get("salidas"))

    if not salidas:
        raise HTTPException(
            400,
            "Un splitter necesita su división (por ejemplo 1 x 16: una entrada y "
            "16 salidas). Elígela en el formulario antes de guardar; sin eso no "
            "se puede materializar en el diagrama.",
        )
    if salidas > MAX_SPLITTER_SALIDAS:
        raise HTTPException(
            400,
            f"Un splitter no puede tener {salidas} salidas: "
            f"el máximo es 1x{MAX_SPLITTER_SALIDAS}.",
        )
    if entradas is not None and entradas not in (1, 2):
        raise HTTPException(
            400,
            f"Un splitter solo admite 1 o 2 entradas (se pidieron {entradas}).",
        )

# ── ODF: bandejas × puertos por bandeja = total ──────────────────────────────
# Un ODF se declara por BANDEJAS y PUERTOS POR BANDEJA; el total es el producto.
# El tope de 256 es el mismo que aplica la materialización de puertos por equipo.
MAX_ODF_BANDEJAS = 24
MAX_ODF_PUERTOS_BANDEJA = 24
MAX_ODF_PUERTOS = 256


def _normalizar_odf(props: Dict[str, Any]) -> Dict[str, Any]:
    """Reparte un ODF en bandejas × puertos por bandeja y fija su total.

    - Con bandejas y por-bandeja manda el producto (lo que ve el usuario).
    - Un tipo viejo con solo `puertos` conserva su total y se reparte solo.
    """
    bandejas = _entero(props.get("bandejas"))
    por = _entero(props.get("puertos_bandeja"))
    total = _entero(props.get("puertos"))

    bandejas = max(1, min(MAX_ODF_BANDEJAS, bandejas)) if bandejas else None
    por = max(1, min(MAX_ODF_PUERTOS_BANDEJA, por)) if por else None
    total = max(1, min(MAX_ODF_PUERTOS, total)) if total else None

    if bandejas and por:
        total = bandejas * por
    elif bandejas and total:
        por = max(1, -(-total // bandejas))
        total = bandejas * por
    elif por and total:
        bandejas = max(1, -(-total // por))
        total = bandejas * por
    elif total:
        bandejas = max(1, -(-total // 12))
        por = max(1, -(-total // bandejas))
        total = bandejas * por
    else:
        bandejas, por, total = 2, 12, 24

    if total > MAX_ODF_PUERTOS:
        raise HTTPException(
            400,
            f"Un ODF no puede tener más de {MAX_ODF_PUERTOS} puertos "
            f"({bandejas} bandejas × {por} = {total}). Baja las bandejas o los "
            "puertos por bandeja.",
        )

    props["bandejas"] = int(bandejas)
    props["puertos_bandeja"] = int(por)
    props["puertos"] = int(total)
    return props


def _fusiones_del_tipo(tipo_id: int, db: Session) -> Dict[str, int]:
    """
    Cuenta lo que ya está «cableado» con este tipo de cable:
      · hilos empalmados o conectados,
      · hilos con un extremo anclado a un nodo (los que usa el diagrama de la caja).
    Es la señal de que cambiarle la estructura (con buffer ↔ drop) rompería el
    diagrama de cualquier caja que ya lo esté usando.
    """
    cables = [
        fila.id
        for fila in db.query(models.FtthElemento.id)
        .filter(
            models.FtthElemento.tipo_id == tipo_id,
            models.FtthElemento.categoria == "cables",
        )
        .all()
    ]
    if not cables:
        return {"cables": 0, "empalmados": 0, "anclados": 0}

    empalmados = (
        db.query(logica.FtthCableFibra)
        .filter(
            logica.FtthCableFibra.elemento_id.in_(cables),
            logica.FtthCableFibra.estado.in_(("empalmado", "conectado")),
        )
        .count()
    )
    anclados = (
        db.query(logica.FtthFibraExtremo)
        .join(logica.FtthCableFibra, logica.FtthCableFibra.id == logica.FtthFibraExtremo.fibra_id)
        .filter(
            logica.FtthCableFibra.elemento_id.in_(cables),
            logica.FtthFibraExtremo.nodo_id.isnot(None),
        )
        .count()
    )
    return {"cables": len(cables), "empalmados": empalmados, "anclados": anclados}


def _normalizar_propiedades(categoria: str, propiedades: Dict[str, Any]) -> Dict[str, Any]:
    """
    Valida y normaliza las propiedades de un tipo ANTES de guardarlo.

    - splitter → división utilizable (lo de siempre).
    - odf      → reparto bandejas × puertos por bandeja (el total se calcula).
    - cables   → estructura (con buffer / drop): looses, total de fibras, fibras
                 por buffer calculadas y la plantilla visual que le toca.
    Devuelve el diccionario que se guarda en `ftth_tipos.propiedades`.
    """
    props = dict(propiedades or {})
    cat = str(categoria or "").strip().lower()

    if cat == "splitter":
        _validar_propiedades(cat, props)
        clase_raw = str(props.get("clase") or "").strip().upper()
        if clase_raw in ("AF", "AC"):
            props["clase"] = clase_raw
        elif "cliente" in props:
            props["clase"] = "AC" if bool(props.get("cliente")) else "AF"
        else:
            props["clase"] = "AF"
        if "cliente" in props:
            props["cliente"] = bool(props.get("cliente"))
        else:
            props["cliente"] = True
        return props

    if cat == "odf":
        return _normalizar_odf(props)

    if cat == "olt":
        formato = str(props.get("formato") or "compacto").strip().lower()
        slots_detalle = props.get("slots_detalle")
        if formato == "modular" and isinstance(slots_detalle, list) and slots_detalle:
            suma_pon = sum(int(s.get("puertos") or 0) for s in slots_detalle if isinstance(s, dict))
            props["puertos_pon"] = suma_pon
        return props

    if cat == "cables":
        try:
            return logica.normalizar_cable(props)
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error))

    return props


@router.get("/{categoria}", response_model=List[TipoResponse])
def listar_tipos(categoria: str, proyecto_id: int, db: Session = Depends(get_db),
                 usuario=Depends(usuario_actual)):
    proyecto_del_tenant(db, proyecto_id, usuario)
    # Devuelve las plantillas de la RAMA completa (p. ej. poste/pole comparten
    # rama «postes») para que el selector de Tipo en Propiedades pueda cambiar
    # entre plantillas compatibles sin mezclar ramas distintas.
    categorias = ramas.categorias_de_rama(categoria)
    return db.query(models.FtthTipo).filter(
        models.FtthTipo.categoria.in_(list(categorias)),
        models.FtthTipo.proyecto_id == proyecto_id
    ).all()

@router.post("/", response_model=TipoResponse)
def crear_tipo(payload: TipoCreate, db: Session = Depends(get_db),
               usuario=Depends(usuario_actual)):
    proyecto_del_tenant(db, payload.proyecto_id, usuario)
    propiedades = _normalizar_propiedades(payload.categoria, payload.propiedades)
    nuevo = models.FtthTipo(**{**payload.dict(), "propiedades": propiedades})
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return nuevo

@router.put("/{tipo_id}", response_model=TipoResponse)
def actualizar_tipo(tipo_id: int, payload: TipoCreate, db: Session = Depends(get_db),
                    usuario=Depends(usuario_actual)):
    db_tipo = tipo_del_tenant(db, tipo_id, usuario)
    proyecto_del_tenant(db, payload.proyecto_id, usuario)

    propiedades = _normalizar_propiedades(payload.categoria, payload.propiedades)

    # La ESTRUCTURA de un cable (con buffer ↔ drop) no se puede cambiar si el tipo
    # ya tiene fusiones/conexiones registradas: el diagrama de las cajas que lo
    # usan dejaría de cuadrar (los hilos y los buffers ya no serían los mismos).
    if str(payload.categoria or "").strip().lower() == "cables":
        anterior = str((db_tipo.propiedades or {}).get("estructura") or "").strip().lower()
        nueva = str(propiedades.get("estructura") or "").strip().lower()
        if anterior and nueva and anterior != nueva:
            uso = _fusiones_del_tipo(tipo_id, db)
            if uso["empalmados"] or uso["anclados"]:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"No se puede cambiar la estructura de «{db_tipo.nombre_id}» de "
                        f"«{anterior}» a «{nueva}»: ya tiene {uso['empalmados']} hilo(s) "
                        f"empalmado(s)/conectado(s) y {uso['anclados']} hilo(s) anclado(s) a un "
                        "nodo. Romperías el diagrama de las cajas que ya lo usan. Crea un tipo "
                        "nuevo para la otra estructura."
                    ),
                )

    for k, v in payload.dict().items():
        setattr(db_tipo, k, propiedades if k == "propiedades" else v)

    db.flush()

    if str(payload.categoria or "").strip().lower() == "cables":
        from app.api import ftth_logica as logica_router
        cables_afectados = db.query(models.FtthElemento).filter(
            models.FtthElemento.tipo_id == db_tipo.id,
            models.FtthElemento.categoria == "cables"
        ).all()
        for cable_elem in cables_afectados:
            logica_router.sincronizar_cambio_tipo_cable(db, cable_elem, db_tipo)

    db.commit()
    db.refresh(db_tipo)
    return db_tipo

@router.delete("/{tipo_id}")
def eliminar_tipo(tipo_id: int, db: Session = Depends(get_db),
                  usuario=Depends(usuario_actual)):
    db_tipo = tipo_del_tenant(db, tipo_id, usuario)

    # Regla OZmap / Integridad Referencial:
    # No se puede eliminar una plantilla si hay elementos implantados en el mapa usándola.
    elementos_en_uso = db.query(models.FtthElemento).filter(
        models.FtthElemento.tipo_id == tipo_id
    ).count()

    if elementos_en_uso > 0:
        cat_nombre = {
            "cables": "cable(s) de fibra",
            "cajanap": "caja(s) NAP",
            "manga": "manga(s)",
            "poste": "poste(s)",
            "armario": "armario(s)",
            "splitter": "splitter(s)",
            "olt": "OLT(s)",
            "odf": "ODF(s)"
        }.get(db_tipo.categoria, "elemento(s)")

        raise HTTPException(
            status_code=400,
            detail=(
                f"No se puede eliminar la plantilla «{db_tipo.nombre_id}»: existen actualmente "
                f"{elementos_en_uso} {cat_nombre} en el mapa utilizando este tipo. "
                "Para eliminarlo, primero debes cambiar el tipo o eliminar esos elementos del mapa."
            )
        )

    # La secuencia visible es por plantilla: si la plantilla se elimina, su
    # contador también; así un id de tipo reutilizado (SQLite) no hereda el
    # correlativo de la plantilla anterior.
    db.query(logica.FtthSecuencia).filter(
        logica.FtthSecuencia.proyecto_id == db_tipo.proyecto_id,
        logica.FtthSecuencia.clave == logica.clave_secuencia_tipo(tipo_id),
    ).delete(synchronize_session=False)
    db.delete(db_tipo)
    db.commit()
    return {"message": "Eliminado correctamente"}
