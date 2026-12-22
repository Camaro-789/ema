from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth import usuario_actual
from app.tenant import elemento_del_tenant, proyecto_del_tenant
from app.models.ftth_models import Carpeta, CarpetaElemento, FtthElemento

router = APIRouter(prefix="/api/carpetas", tags=["ftth-carpetas"])


def _carpeta_del_tenant(db: Session, carpeta_id: int, usuario) -> Carpeta:
    c = db.query(Carpeta).filter(Carpeta.id == carpeta_id).first()
    if not c:
        raise HTTPException(404)
    proyecto_del_tenant(db, c.proyecto_id, usuario)
    return c


def _siguiente_orden_carpeta(
    db: Session, proyecto_id: int, carpeta_padre_id: Optional[int], excluir_id: Optional[int] = None
) -> int:
    consulta = db.query(func.max(Carpeta.orden)).filter(
        Carpeta.proyecto_id == proyecto_id,
        Carpeta.carpeta_padre_id.is_(None) if carpeta_padre_id is None
        else Carpeta.carpeta_padre_id == carpeta_padre_id,
    )
    if excluir_id is not None:
        consulta = consulta.filter(Carpeta.id != excluir_id)
    maximo = consulta.scalar()
    return int(maximo) + 1 if maximo is not None else 0


class CarpetaCreate(BaseModel):
    proyecto_id: int
    nombre: str = Field(..., min_length=1, max_length=200)
    carpeta_padre_id: Optional[int] = None
    orden: Optional[int] = None


class CarpetaUpdate(BaseModel):
    nombre: Optional[str] = None
    carpeta_padre_id: Optional[int] = None
    orden: Optional[int] = None
    visible: Optional[bool] = None


class CarpetaOrdenItem(BaseModel):
    id: int
    carpeta_padre_id: Optional[int] = None
    orden: Optional[int] = None


class CarpetasReordenar(BaseModel):
    proyecto_id: int
    carpetas: list[CarpetaOrdenItem]


class ElementoMover(BaseModel):
    proyecto_id: Optional[int] = None
    carpeta_destino_id: Optional[int] = None


class ElementosMover(BaseModel):
    proyecto_id: Optional[int] = None
    carpeta_destino_id: Optional[int] = None
    elementos: list[dict]
    indice: Optional[int] = None


class ElementosOrden(BaseModel):
    proyecto_id: int
    elementos: list[int]


def _serialize_carpeta(c: Carpeta, db: Session) -> dict:
    subcarpetas = (
        db.query(Carpeta)
        .filter(Carpeta.carpeta_padre_id == c.id)
        .order_by(Carpeta.orden, Carpeta.id)
        .all()
    )
    elementos = (
        db.query(CarpetaElemento)
        .filter(CarpetaElemento.carpeta_id == c.id)
        .order_by(CarpetaElemento.orden, CarpetaElemento.id)
        .all()
    )

    elems_data = []
    for e in elementos:
        el = db.query(FtthElemento).filter(FtthElemento.id == e.elemento_id).first()
        if el:
            elems_data.append({
                "elemento_id": e.elemento_id,
                "elemento_tipo": el.categoria,  # Se mantiene para frontend compatibility
                # Número VISIBLE del objeto (el correlativo por tipo, no el id interno)
                "numero": (el.propiedades_instancia or {}).get("numero"),
                "tipo_nombre": el.tipo.nombre_id if getattr(el, "tipo", None) else None,
                "propiedades_instancia": el.propiedades_instancia or {},
                "orden": e.orden,
            })

    return {
        "id": c.id,
        "proyecto_id": c.proyecto_id,
        "nombre": c.nombre,
        "carpeta_padre_id": c.carpeta_padre_id,
        "orden": c.orden or 0,
        "visible": c.visible,
        "subcarpetas": [_serialize_carpeta(s, db) for s in subcarpetas],
        "elementos": elems_data,
    }


def _es_descendiente(db: Session, carpeta_id: int, candidato_padre_id: int) -> bool:
    actual = candidato_padre_id
    vistos = set()
    while actual is not None:
        if actual in vistos:
            return True
        vistos.add(actual)
        if actual == carpeta_id:
            return True
        carpeta = db.query(Carpeta).filter(Carpeta.id == actual).first()
        if not carpeta:
            return False
        actual = carpeta.carpeta_padre_id
    return False


@router.get("")
def listar_carpetas(proyecto_id: int, db: Session = Depends(get_db),
                    usuario=Depends(usuario_actual)):
    proyecto_del_tenant(db, proyecto_id, usuario)
    carpetas_raiz = (
        db.query(Carpeta)
        .filter(Carpeta.proyecto_id == proyecto_id, Carpeta.carpeta_padre_id == None)  # noqa: E711
        .order_by(Carpeta.orden, Carpeta.id)
        .all()
    )
    return [_serialize_carpeta(c, db) for c in carpetas_raiz]


@router.post("")
def crear_carpeta(payload: CarpetaCreate, db: Session = Depends(get_db),
                  usuario=Depends(usuario_actual)):
    proyecto_del_tenant(db, payload.proyecto_id, usuario)
    if payload.carpeta_padre_id is not None:
        padre = _carpeta_del_tenant(db, payload.carpeta_padre_id, usuario)
        if padre.proyecto_id != payload.proyecto_id:
            raise HTTPException(400, "La carpeta padre debe pertenecer al mismo proyecto")
    orden = payload.orden
    if orden is None:
        orden = _siguiente_orden_carpeta(db, payload.proyecto_id, payload.carpeta_padre_id)
    c = Carpeta(
        proyecto_id=payload.proyecto_id,
        nombre=payload.nombre,
        carpeta_padre_id=payload.carpeta_padre_id,
        orden=orden,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return _serialize_carpeta(c, db)


@router.put("/reordenar")
def reordenar_carpetas(payload: CarpetasReordenar, db: Session = Depends(get_db),
                       usuario=Depends(usuario_actual)):
    proyecto_del_tenant(db, payload.proyecto_id, usuario)
    carpetas = {
        c.id: c for c in db.query(Carpeta).filter(Carpeta.proyecto_id == payload.proyecto_id).all()
    }

    propuestos = {cid: c.carpeta_padre_id for cid, c in carpetas.items()}
    for item in payload.carpetas:
        if item.id not in carpetas:
            raise HTTPException(404, "Carpeta no encontrada en el proyecto")
        if item.carpeta_padre_id is not None and item.carpeta_padre_id not in carpetas:
            raise HTTPException(404, "Carpeta padre no encontrada en el proyecto")
        propuestos[item.id] = item.carpeta_padre_id

    for cid in propuestos:
        actual = propuestos.get(cid)
        vistos = set()
        while actual is not None:
            if actual == cid or actual in vistos:
                raise HTTPException(400, "No se puede crear un ciclo entre carpetas")
            vistos.add(actual)
            actual = propuestos.get(actual)

    for item in payload.carpetas:
        c = carpetas[item.id]
        c.carpeta_padre_id = item.carpeta_padre_id
        if item.orden is not None:
            c.orden = item.orden
    db.commit()
    return {"status": "ok", "carpetas": len(payload.carpetas)}


@router.put("/{carpeta_id}")
def actualizar_carpeta(carpeta_id: int, payload: CarpetaUpdate, db: Session = Depends(get_db),
                       usuario=Depends(usuario_actual)):
    c = _carpeta_del_tenant(db, carpeta_id, usuario)
    if payload.nombre is not None:
        c.nombre = payload.nombre

    if "carpeta_padre_id" in payload.model_fields_set:
        nuevo_padre_id = payload.carpeta_padre_id
        if nuevo_padre_id is not None:
            if nuevo_padre_id == carpeta_id:
                raise HTTPException(400, "Una carpeta no puede contenerse a sí misma")
            padre = db.query(Carpeta).filter(Carpeta.id == nuevo_padre_id).first()
            if not padre:
                raise HTTPException(404, "Carpeta padre no encontrada")
            proyecto_del_tenant(db, padre.proyecto_id, usuario)
            if padre.proyecto_id != c.proyecto_id:
                raise HTTPException(400, "La carpeta padre debe pertenecer al mismo proyecto")
            if _es_descendiente(db, carpeta_id, nuevo_padre_id):
                raise HTTPException(400, "No se puede mover una carpeta dentro de sus descendientes")
        if nuevo_padre_id != c.carpeta_padre_id and "orden" not in payload.model_fields_set:
            c.orden = _siguiente_orden_carpeta(
                db, c.proyecto_id, nuevo_padre_id, excluir_id=c.id
            )
        c.carpeta_padre_id = nuevo_padre_id

    if "orden" in payload.model_fields_set and payload.orden is not None:
        c.orden = payload.orden
    if payload.visible is not None:
        c.visible = payload.visible
    db.commit()
    db.refresh(c)
    return _serialize_carpeta(c, db)


@router.delete("/{carpeta_id}")
def eliminar_carpeta(carpeta_id: int, db: Session = Depends(get_db),
                     usuario=Depends(usuario_actual)):
    c = _carpeta_del_tenant(db, carpeta_id, usuario)

    # Subcarpetas al padre
    subs = db.query(Carpeta).filter(Carpeta.carpeta_padre_id == c.id).order_by(Carpeta.orden, Carpeta.id).all()
    base_orden = _siguiente_orden_carpeta(db, c.proyecto_id, c.carpeta_padre_id, excluir_id=c.id)
    for indice, s in enumerate(subs):
        s.carpeta_padre_id = c.carpeta_padre_id
        s.orden = base_orden + indice

    # Elementos sin carpeta
    db.query(CarpetaElemento).filter(CarpetaElemento.carpeta_id == c.id).delete()

    db.delete(c)
    db.commit()
    return {"message": "Carpeta eliminada"}


def _mover_elementos(
    db: Session,
    usuario,
    proyecto_id: Optional[int],
    carpeta_destino_id: Optional[int],
    elementos_ids: list[int],
    indice: Optional[int] = None,
) -> int:
    """Mueve elementos a una carpeta (o los deja sin carpeta si destino es None).

    En el destino respeta el orden recibido: si se indica `indice`, inserta el
    grupo en esa posición; si no, lo agrega al final. Los elementos repetidos
    se procesan una sola vez.
    """
    if proyecto_id is not None:
        proyecto_del_tenant(db, proyecto_id, usuario)

    destino = None
    if carpeta_destino_id is not None:
        destino = _carpeta_del_tenant(db, carpeta_destino_id, usuario)
        if proyecto_id is not None and destino.proyecto_id != proyecto_id:
            raise HTTPException(400, "La carpeta destino debe pertenecer al proyecto")
        if proyecto_id is None:
            proyecto_id = destino.proyecto_id

    ids_movidos: list[int] = []
    for elem_id in elementos_ids:
        if elem_id in ids_movidos:
            continue
        elemento = elemento_del_tenant(db, elem_id, usuario)
        if proyecto_id is not None and getattr(elemento, "proyecto_id", None) != proyecto_id:
            raise HTTPException(400, "Todos los elementos deben pertenecer al proyecto")
        ids_movidos.append(elem_id)

    if carpeta_destino_id is None:
        for elem_id in ids_movidos:
            rel = db.query(CarpetaElemento).filter(CarpetaElemento.elemento_id == elem_id).first()
            if rel:
                db.delete(rel)
        db.commit()
        return len(ids_movidos)

    relaciones_destino = (
        db.query(CarpetaElemento)
        .filter(CarpetaElemento.carpeta_id == carpeta_destino_id)
        .order_by(CarpetaElemento.orden, CarpetaElemento.id)
        .all()
    )
    conjunto_movidos = set(ids_movidos)
    restantes = [rel for rel in relaciones_destino if rel.elemento_id not in conjunto_movidos]

    relaciones_movidas = []
    for elem_id in ids_movidos:
        rel = db.query(CarpetaElemento).filter(CarpetaElemento.elemento_id == elem_id).first()
        if rel:
            rel.carpeta_id = carpeta_destino_id
        else:
            rel = CarpetaElemento(carpeta_id=carpeta_destino_id, elemento_id=elem_id, orden=0)
            db.add(rel)
        relaciones_movidas.append(rel)

    if indice is None:
        posicion = len(restantes)
    else:
        posicion = max(0, min(int(indice), len(restantes)))
    nuevas = restantes[:posicion] + relaciones_movidas + restantes[posicion:]
    for orden, rel in enumerate(nuevas):
        rel.orden = orden

    db.commit()
    return len(ids_movidos)


# Nota: El JS enviaba /api/carpetas/elementos/tipo/elemId.
# Ahora que el tipo ya no es clave primaria compuesta, solo necesitamos elem_id,
# pero mantendremos la firma URL igual para que el frontend no rompa
@router.put("/elementos/{tipo}/{elem_id}")
def mover_elemento(tipo: str, elem_id: int, payload: ElementoMover, db: Session = Depends(get_db),
                   usuario=Depends(usuario_actual)):
    movidos = _mover_elementos(
        db, usuario, payload.proyecto_id, payload.carpeta_destino_id, [int(elem_id)]
    )
    return {"status": "ok", "movidos": movidos}


@router.put("/elementos/mover-lote")
def mover_elementos_lote(payload: ElementosMover, db: Session = Depends(get_db),
                         usuario=Depends(usuario_actual)):
    ids: list[int] = []
    for item in payload.elementos:
        try:
            ids.append(int(item["elemento_id"]))
        except (KeyError, TypeError, ValueError):
            raise HTTPException(400, "Cada elemento debe incluir elemento_id válido")
    movidos = _mover_elementos(
        db,
        usuario,
        payload.proyecto_id,
        payload.carpeta_destino_id,
        ids,
        indice=payload.indice,
    )
    return {"status": "ok", "movidos": movidos}


@router.put("/{carpeta_id}/elementos/orden")
def ordenar_elementos(carpeta_id: int, payload: ElementosOrden,
                      db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    carpeta = _carpeta_del_tenant(db, carpeta_id, usuario)
    proyecto_del_tenant(db, payload.proyecto_id, usuario)
    if carpeta.proyecto_id != payload.proyecto_id:
        raise HTTPException(400, "La carpeta debe pertenecer al proyecto")

    relaciones = db.query(CarpetaElemento).filter(CarpetaElemento.carpeta_id == carpeta_id).all()
    por_elemento = {rel.elemento_id: rel for rel in relaciones}
    ids_validos = set(por_elemento)
    ids_ordenados: list[int] = []
    vistos: set[int] = set()
    for item in payload.elementos:
        if item in ids_validos and item not in vistos:
            ids_ordenados.append(item)
            vistos.add(item)
    for item in ids_validos:
        if item not in vistos:
            ids_ordenados.append(item)

    for orden, elem_id in enumerate(ids_ordenados):
        por_elemento[elem_id].orden = orden
    db.commit()
    return {"status": "ok", "movidos": len(ids_ordenados)}


@router.delete("/{carpeta_id}/elementos/{tipo}/{elem_id}")
def quitar_elemento(carpeta_id: int, tipo: str, elem_id: int, db: Session = Depends(get_db),
                    usuario=Depends(usuario_actual)):
    _carpeta_del_tenant(db, carpeta_id, usuario)
    elemento_del_tenant(db, elem_id, usuario)
    rel = db.query(CarpetaElemento).filter(
        CarpetaElemento.carpeta_id == carpeta_id,
        CarpetaElemento.elemento_id == elem_id
    ).first()
    if rel:
        db.delete(rel)
        db.commit()
    return {"status": "ok"}
