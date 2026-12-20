"""API de operaciones de campo: cuadrillas y órdenes de trabajo (Fase C)."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import require_roles, usuario_actual
from app import config
from app.database import get_db
from app.domain.webhooks import encolar_evento
from app.models.operaciones import Cuadrilla, OrdenTrabajo

router = APIRouter(prefix="/api/operaciones", tags=["operaciones"])

puede_escribir = require_roles("admin", "ingeniero", "supervisor", "tecnico")


def _tenant(usuario) -> int:
    return int(getattr(usuario, "tenant_id", 1) or 1)

ESTADOS = ("pendiente", "asignada", "en_curso", "completada", "cancelada")
TRANSICIONES = {
    "pendiente": {"asignada", "en_curso", "cancelada"},
    "asignada": {"pendiente", "en_curso", "cancelada"},
    "en_curso": {"completada", "cancelada"},
    "completada": set(),
    "cancelada": set(),
}
PRIORIDADES = ("baja", "media", "alta", "critica")
EXTENSIONES = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}


def _lista(texto: Optional[str]) -> List[Any]:
    try:
        valor = json.loads(texto or "[]")
        return valor if isinstance(valor, list) else []
    except (TypeError, ValueError):
        return []


def _serializar_cuadrilla(c: Cuadrilla) -> dict:
    return {
        "id": c.id,
        "proyecto_id": c.proyecto_id,
        "nombre": c.nombre,
        "lider": c.lider,
        "integrantes": _lista(c.integrantes),
        "telefono": c.telefono,
        "activo": bool(c.activo),
        "creado_en": c.creado_en.isoformat() if c.creado_en else None,
    }


def _sla_limite(o: OrdenTrabajo) -> Optional[datetime]:
    base = o.fecha_programada or o.fecha_creacion
    if not base:
        return None
    return base + timedelta(hours=int(o.sla_horas or 0))


def _serializar_orden(o: OrdenTrabajo) -> dict:
    limite = _sla_limite(o)
    vencida = bool(
        limite
        and o.estado not in ("completada", "cancelada")
        and datetime.now() > limite
    )
    return {
        "id": o.id,
        "proyecto_id": o.proyecto_id,
        "codigo": o.codigo,
        "tipo": o.tipo,
        "titulo": o.titulo,
        "descripcion": o.descripcion,
        "prioridad": o.prioridad,
        "estado": o.estado,
        "cliente_id": o.cliente_id,
        "elemento_id": o.elemento_id,
        "cuadrilla_id": o.cuadrilla_id,
        "fecha_programada": o.fecha_programada.isoformat() if o.fecha_programada else None,
        "sla_horas": o.sla_horas,
        "sla_limite": limite.isoformat() if limite else None,
        "sla_vencida": vencida,
        "fecha_creacion": o.fecha_creacion.isoformat() if o.fecha_creacion else None,
        "fecha_inicio": o.fecha_inicio.isoformat() if o.fecha_inicio else None,
        "fecha_cierre": o.fecha_cierre.isoformat() if o.fecha_cierre else None,
        "checklist": _lista(o.checklist),
        "evidencias": _lista(o.evidencias),
        "firma": o.firma,
        "notas": o.notas,
        "creado_por": o.creado_por,
    }


# ── Cuadrillas ─────────────────────────────────────────────────────────────

class CuadrillaCreate(BaseModel):
    proyecto_id: int
    nombre: str
    lider: Optional[str] = None
    integrantes: List[str] = []
    telefono: Optional[str] = None
    activo: bool = True


class CuadrillaUpdate(BaseModel):
    nombre: Optional[str] = None
    lider: Optional[str] = None
    integrantes: Optional[List[str]] = None
    telefono: Optional[str] = None
    activo: Optional[bool] = None


@router.get("/cuadrillas", summary="Listar cuadrillas del proyecto")
def listar_cuadrillas(proyecto_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tenant_id = _tenant(usuario)
    filas = (
        db.query(Cuadrilla)
        .filter(Cuadrilla.proyecto_id == proyecto_id, Cuadrilla.tenant_id == tenant_id)
        .order_by(Cuadrilla.nombre.asc())
        .all()
    )
    return [_serializar_cuadrilla(c) for c in filas]


@router.post("/cuadrillas", summary="Crear cuadrilla")
def crear_cuadrilla(datos: CuadrillaCreate, db: Session = Depends(get_db), _usuario=Depends(puede_escribir)):
    tenant_id = _tenant(_usuario)
    nombre = (datos.nombre or "").strip()
    if not nombre:
        raise HTTPException(status_code=400, detail="El nombre de la cuadrilla es obligatorio.")
    c = Cuadrilla(
        tenant_id=tenant_id,
        proyecto_id=datos.proyecto_id,
        nombre=nombre,
        lider=(datos.lider or "").strip() or None,
        integrantes=json.dumps([str(x) for x in (datos.integrantes or [])], ensure_ascii=False),
        telefono=(datos.telefono or "").strip() or None,
        activo=bool(datos.activo),
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return _serializar_cuadrilla(c)


@router.patch("/cuadrillas/{cuadrilla_id}", summary="Editar cuadrilla")
def editar_cuadrilla(cuadrilla_id: int, datos: CuadrillaUpdate, db: Session = Depends(get_db), _usuario=Depends(puede_escribir)):
    c = db.query(Cuadrilla).filter(Cuadrilla.id == cuadrilla_id).first()
    if not c:
        raise HTTPException(status_code=404)
    if datos.nombre is not None:
        c.nombre = datos.nombre.strip() or c.nombre
    if datos.lider is not None:
        c.lider = datos.lider.strip() or None
    if datos.integrantes is not None:
        c.integrantes = json.dumps([str(x) for x in datos.integrantes], ensure_ascii=False)
    if datos.telefono is not None:
        c.telefono = datos.telefono.strip() or None
    if datos.activo is not None:
        c.activo = bool(datos.activo)
    db.commit()
    db.refresh(c)
    return _serializar_cuadrilla(c)


@router.delete("/cuadrillas/{cuadrilla_id}", summary="Eliminar cuadrilla")
def eliminar_cuadrilla(cuadrilla_id: int, db: Session = Depends(get_db), _usuario=Depends(puede_escribir)):
    c = db.query(Cuadrilla).filter(Cuadrilla.id == cuadrilla_id).first()
    if not c:
        raise HTTPException(status_code=404)
    db.query(OrdenTrabajo).filter(OrdenTrabajo.cuadrilla_id == cuadrilla_id).update(
        {OrdenTrabajo.cuadrilla_id: None}
    )
    db.delete(c)
    db.commit()
    return {"status": "eliminado"}


# ── Órdenes de trabajo ─────────────────────────────────────────────────────

class OrdenCreate(BaseModel):
    proyecto_id: int
    titulo: str
    tipo: str = "instalacion"
    descripcion: Optional[str] = None
    prioridad: str = "media"
    cliente_id: Optional[int] = None
    elemento_id: Optional[int] = None
    cuadrilla_id: Optional[int] = None
    fecha_programada: Optional[datetime] = None
    sla_horas: int = 24
    checklist: List[dict] = []
    notas: Optional[str] = None


class OrdenUpdate(BaseModel):
    titulo: Optional[str] = None
    tipo: Optional[str] = None
    descripcion: Optional[str] = None
    prioridad: Optional[str] = None
    cliente_id: Optional[int] = None
    elemento_id: Optional[int] = None
    cuadrilla_id: Optional[int] = None
    fecha_programada: Optional[datetime] = None
    sla_horas: Optional[int] = None
    notas: Optional[str] = None


class EstadoCambio(BaseModel):
    estado: str
    notas: Optional[str] = None


class ChecklistCambio(BaseModel):
    items: List[dict]


def _siguiente_codigo(db: Session, proyecto_id: int) -> str:
    n = db.query(func.count(OrdenTrabajo.id)).filter(
        OrdenTrabajo.proyecto_id == proyecto_id
    ).scalar() or 0
    while True:
        n += 1
        codigo = f"OT-{proyecto_id}-{n:04d}"
        existe = db.query(OrdenTrabajo).filter(
            OrdenTrabajo.proyecto_id == proyecto_id,
            OrdenTrabajo.codigo == codigo,
        ).first()
        if not existe:
            return codigo


def _checklist_normalizada(items: List[dict]) -> str:
    salida = []
    for i, item in enumerate(items or [], start=1):
        texto = str((item or {}).get("texto") or "").strip()
        if not texto:
            continue
        salida.append({
            "id": int((item or {}).get("id") or i),
            "texto": texto,
            "hecho": bool((item or {}).get("hecho")),
        })
    return json.dumps(salida, ensure_ascii=False)


@router.get("/ordenes", summary="Listar órdenes de trabajo")
def listar_ordenes(
    proyecto_id: int,
    response: Response,
    estado: Optional[str] = None,
    cuadrilla_id: Optional[int] = None,
    limite: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    tenant_id = _tenant(usuario)
    q = db.query(OrdenTrabajo).filter(
        OrdenTrabajo.proyecto_id == proyecto_id,
        OrdenTrabajo.tenant_id == tenant_id,
    )
    if estado:
        q = q.filter(OrdenTrabajo.estado == estado)
    if cuadrilla_id:
        q = q.filter(OrdenTrabajo.cuadrilla_id == cuadrilla_id)
    total = q.count()
    filas = q.order_by(OrdenTrabajo.fecha_creacion.desc(), OrdenTrabajo.id.desc()).offset(offset).limit(limite).all()
    response.headers["X-Total-Count"] = str(total)
    response.headers["X-Limit"] = str(limite)
    response.headers["X-Offset"] = str(offset)
    return [_serializar_orden(o) for o in filas]


@router.post("/ordenes", summary="Crear orden de trabajo")
def crear_orden(datos: OrdenCreate, db: Session = Depends(get_db), usuario=Depends(puede_escribir)):
    tenant_id = _tenant(usuario)
    titulo = (datos.titulo or "").strip()
    if not titulo:
        raise HTTPException(status_code=400, detail="El título es obligatorio.")
    prioridad = (datos.prioridad or "media").lower()
    if prioridad not in PRIORIDADES:
        raise HTTPException(status_code=400, detail=f"Prioridad inválida. Usa {PRIORIDADES}.")
    if datos.cuadrilla_id:
        if not db.query(Cuadrilla).filter(Cuadrilla.id == datos.cuadrilla_id, Cuadrilla.tenant_id == tenant_id).first():
            raise HTTPException(status_code=400, detail="La cuadrilla no existe.")
    o = OrdenTrabajo(
        tenant_id=tenant_id,
        proyecto_id=datos.proyecto_id,
        codigo=_siguiente_codigo(db, datos.proyecto_id),
        tipo=(datos.tipo or "instalacion").strip().lower(),
        titulo=titulo,
        descripcion=(datos.descripcion or "").strip() or None,
        prioridad=prioridad,
        estado="asignada" if datos.cuadrilla_id else "pendiente",
        cliente_id=datos.cliente_id,
        elemento_id=datos.elemento_id,
        cuadrilla_id=datos.cuadrilla_id,
        fecha_programada=datos.fecha_programada,
        sla_horas=max(1, int(datos.sla_horas or 24)),
        checklist=_checklist_normalizada(datos.checklist),
        notas=(datos.notas or "").strip() or None,
        creado_por=getattr(usuario, "nombre", None) or getattr(usuario, "usuario", None),
    )
    db.add(o)
    db.commit()
    db.refresh(o)
    return _serializar_orden(o)


@router.get("/ordenes/{orden_id}", summary="Detalle de una orden")
def obtener_orden(orden_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    o = db.query(OrdenTrabajo).filter(
        OrdenTrabajo.id == orden_id,
        OrdenTrabajo.tenant_id == _tenant(usuario),
    ).first()
    if not o:
        raise HTTPException(status_code=404)
    return _serializar_orden(o)


@router.patch("/ordenes/{orden_id}", summary="Editar orden de trabajo")
def editar_orden(orden_id: int, datos: OrdenUpdate, db: Session = Depends(get_db), _usuario=Depends(puede_escribir)):
    o = db.query(OrdenTrabajo).filter(
        OrdenTrabajo.id == orden_id,
        OrdenTrabajo.tenant_id == _tenant(_usuario),
    ).first()
    if not o:
        raise HTTPException(status_code=404)
    if o.estado in ("completada", "cancelada"):
        raise HTTPException(status_code=400, detail="La orden ya está cerrada.")
    if datos.titulo is not None:
        o.titulo = datos.titulo.strip() or o.titulo
    if datos.tipo is not None:
        o.tipo = datos.tipo.strip().lower() or o.tipo
    if datos.descripcion is not None:
        o.descripcion = datos.descripcion.strip() or None
    if datos.prioridad is not None:
        prioridad = datos.prioridad.lower()
        if prioridad not in PRIORIDADES:
            raise HTTPException(status_code=400, detail=f"Prioridad inválida. Usa {PRIORIDADES}.")
        o.prioridad = prioridad
    if datos.cuadrilla_id is not None:
        if datos.cuadrilla_id and not db.query(Cuadrilla).filter(
            Cuadrilla.id == datos.cuadrilla_id
        ).first():
            raise HTTPException(status_code=400, detail="La cuadrilla no existe.")
        o.cuadrilla_id = datos.cuadrilla_id or None
        if o.cuadrilla_id and o.estado == "pendiente":
            o.estado = "asignada"
    if datos.cliente_id is not None:
        o.cliente_id = datos.cliente_id
    if datos.elemento_id is not None:
        o.elemento_id = datos.elemento_id
    if datos.fecha_programada is not None:
        o.fecha_programada = datos.fecha_programada
    if datos.sla_horas is not None:
        o.sla_horas = max(1, int(datos.sla_horas))
    if datos.notas is not None:
        o.notas = datos.notas.strip() or None
    db.commit()
    db.refresh(o)
    return _serializar_orden(o)


@router.post("/ordenes/{orden_id}/estado", summary="Cambiar estado de la orden")
def cambiar_estado(orden_id: int, datos: EstadoCambio, db: Session = Depends(get_db), _usuario=Depends(puede_escribir)):
    o = db.query(OrdenTrabajo).filter(
        OrdenTrabajo.id == orden_id,
        OrdenTrabajo.tenant_id == _tenant(_usuario),
    ).first()
    if not o:
        raise HTTPException(status_code=404)
    nuevo = (datos.estado or "").strip().lower()
    if nuevo not in ESTADOS:
        raise HTTPException(status_code=400, detail=f"Estado inválido. Usa {ESTADOS}.")
    if nuevo == o.estado:
        return _serializar_orden(o)
    if nuevo not in TRANSICIONES.get(o.estado, set()):
        raise HTTPException(
            status_code=400,
            detail=f"No se puede pasar de '{o.estado}' a '{nuevo}'.",
        )
    if nuevo in ("asignada", "en_curso") and not o.cuadrilla_id:
        raise HTTPException(status_code=400, detail="Asigna una cuadrilla antes de iniciar.")
    anterior = o.estado
    o.estado = nuevo
    if nuevo == "en_curso" and not o.fecha_inicio:
        o.fecha_inicio = datetime.now()
    if nuevo == "completada":
        o.fecha_cierre = datetime.now()
    if datos.notas:
        o.notas = datos.notas.strip()
    encolar_evento(db, _tenant(_usuario), "orden.estado", {
        "id": o.id,
        "proyecto_id": o.proyecto_id,
        "estado_anterior": anterior,
        "estado_nuevo": nuevo,
    })
    db.commit()
    db.refresh(o)
    return _serializar_orden(o)


@router.put("/ordenes/{orden_id}/checklist", summary="Actualizar checklist")
def actualizar_checklist(orden_id: int, datos: ChecklistCambio, db: Session = Depends(get_db), _usuario=Depends(puede_escribir)):
    o = db.query(OrdenTrabajo).filter(
        OrdenTrabajo.id == orden_id,
        OrdenTrabajo.tenant_id == _tenant(_usuario),
    ).first()
    if not o:
        raise HTTPException(status_code=404)
    o.checklist = _checklist_normalizada(datos.items)
    db.commit()
    db.refresh(o)
    return _serializar_orden(o)


class FirmaCambio(BaseModel):
    firma: str
    nombre: Optional[str] = None


@router.post("/ordenes/{orden_id}/firma", summary="Guardar firma del cliente")
def firmar_orden(orden_id: int, datos: FirmaCambio, db: Session = Depends(get_db), _usuario=Depends(puede_escribir)):
    o = db.query(OrdenTrabajo).filter(OrdenTrabajo.id == orden_id).first()
    if not o:
        raise HTTPException(status_code=404)
    firma = (datos.firma or "").strip()
    if not firma.startswith("data:image/"):
        raise HTTPException(status_code=400, detail="La firma debe ser una imagen data URL.")
    if len(firma) > 3_000_000:
        raise HTTPException(status_code=400, detail="La firma es demasiado grande.")
    o.firma = firma
    if datos.nombre:
        prefijo = (o.notas or "").strip()
        o.notas = (prefijo + "\n" if prefijo else "") + f"Firmado por: {datos.nombre.strip()}"
    db.commit()
    db.refresh(o)
    return _serializar_orden(o)


@router.delete("/ordenes/{orden_id}", summary="Eliminar orden")
def eliminar_orden(orden_id: int, db: Session = Depends(get_db), _usuario=Depends(puede_escribir)):
    o = db.query(OrdenTrabajo).filter(
        OrdenTrabajo.id == orden_id,
        OrdenTrabajo.tenant_id == _tenant(_usuario),
    ).first()
    if not o:
        raise HTTPException(status_code=404)
    db.delete(o)
    db.commit()
    return {"status": "eliminado"}


# ── Evidencias ─────────────────────────────────────────────────────────────

def _carpeta_evidencias(orden_id: int) -> Path:
    base = (
        Path(config.EVIDENCIAS_DIR)
        if config.EVIDENCIAS_DIR
        else Path(__file__).resolve().parents[3] / "data" / "evidencias"
    )
    carpeta = base / str(orden_id)
    carpeta.mkdir(parents=True, exist_ok=True)
    return carpeta


@router.post("/ordenes/{orden_id}/evidencias", summary="Subir evidencia fotográfica")
async def subir_evidencia(
    orden_id: int,
    archivo: UploadFile = File(...),
    db: Session = Depends(get_db),
    _usuario=Depends(puede_escribir),
):
    o = db.query(OrdenTrabajo).filter(OrdenTrabajo.id == orden_id).first()
    if not o:
        raise HTTPException(status_code=404)
    original = Path(archivo.filename or "evidencia")
    ext = original.suffix.lower()
    if ext not in EXTENSIONES:
        raise HTTPException(status_code=400, detail=f"Extensión no permitida: {ext}")
    contenido = await archivo.read()
    if len(contenido) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="La evidencia supera 10 MB.")
    nombre = f"{uuid.uuid4().hex}{ext}"
    ruta = _carpeta_evidencias(orden_id) / nombre
    ruta.write_bytes(contenido)
    evidencias = _lista(o.evidencias)
    evidencias.append({
        "nombre": original.name,
        "archivo": nombre,
        "subido_en": datetime.now().isoformat(timespec="seconds"),
        "bytes": len(contenido),
    })
    o.evidencias = json.dumps(evidencias, ensure_ascii=False)
    db.commit()
    db.refresh(o)
    return _serializar_orden(o)


@router.get("/ordenes/{orden_id}/evidencias/{archivo}", summary="Descargar evidencia")
def descargar_evidencia(orden_id: int, archivo: str, db: Session = Depends(get_db)):
    o = db.query(OrdenTrabajo).filter(OrdenTrabajo.id == orden_id).first()
    if not o:
        raise HTTPException(status_code=404)
    permitidos = {e.get("archivo") for e in _lista(o.evidencias)}
    if archivo not in permitidos:
        raise HTTPException(status_code=404)
    ruta = _carpeta_evidencias(orden_id) / archivo
    if not ruta.exists():
        raise HTTPException(status_code=404)
    return FileResponse(str(ruta))


# ── Resumen / cumplimiento ─────────────────────────────────────────────────

@router.get("/resumen", summary="Resumen de operaciones y SLA")
def resumen_operaciones(proyecto_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tenant_id = _tenant(usuario)
    ordenes = db.query(OrdenTrabajo).filter(
        OrdenTrabajo.proyecto_id == proyecto_id,
        OrdenTrabajo.tenant_id == tenant_id,
    ).all()
    por_estado = {e: 0 for e in ESTADOS}
    por_prioridad = {p: 0 for p in PRIORIDADES}
    vencidas = 0
    for o in ordenes:
        por_estado[o.estado] = por_estado.get(o.estado, 0) + 1
        por_prioridad[o.prioridad] = por_prioridad.get(o.prioridad, 0) + 1
        if _serializar_orden(o)["sla_vencida"]:
            vencidas += 1
    cuadrillas = db.query(func.count(Cuadrilla.id)).filter(
        Cuadrilla.proyecto_id == proyecto_id,
        Cuadrilla.tenant_id == tenant_id,
        Cuadrilla.activo.is_(True),
    ).scalar() or 0
    return {
        "proyecto_id": proyecto_id,
        "total": len(ordenes),
        "por_estado": por_estado,
        "por_prioridad": por_prioridad,
        "sla_vencidas": vencidas,
        "cuadrillas_activas": int(cuadrillas),
    }
