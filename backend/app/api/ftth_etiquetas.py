from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.auth import usuario_actual
from app.database import get_db
from sqlalchemy.orm.attributes import flag_modified
import app.models.spatial  # Asegurar registro de MapProject para claves foraneas
from app.models.spatial import MapProject
from app.models.ftth_models import FtthEtiqueta, FtthElemento
from app.models.ftth_logica import FtthDispositivo
from app.tenant import proyecto_del_tenant

router = APIRouter(prefix="/api/etiquetas", tags=["ftth-etiquetas"])


def _tenant(usuario) -> int:
    return int(getattr(usuario, "tenant_id", 1) or 1)

DEFAULTS_ETIQUETAS = [
    # Cables
    ("Fibra Óptica", "#0284c7", "cables"),
    ("ADSS", "#10b981", "cables"),
    ("DROP", "#f59e0b", "cables"),
    ("Subterráneo", "#6366f1", "cables"),
    ("Troncal", "#ef4444", "cables"),
    ("Distribución", "#8b5cf6", "cables"),
    # Splitters
    ("Splitter Primario", "#0ea5e9", "splitters"),
    ("Splitter Secundario", "#10b981", "splitters"),
    ("Balanceado", "#f59e0b", "splitters"),
    ("Desbalanceado", "#ef4444", "splitters"),
    # Cajas (NAP / Manga)
    ("Caja NAP 8P", "#06b6d4", "cajas"),
    ("Caja NAP 16P", "#3b82f6", "cajas"),
    ("Manga Troncal", "#8b5cf6", "cajas"),
    ("Derivación", "#ec4899", "cajas"),
    # Armarios (POPs)
    ("OLT Central", "#14b8a6", "armarios"),
    ("Rack Primario", "#6366f1", "armarios"),
    ("HUB Distribución", "#f97316", "armarios"),
    # OLTs
    ("OLT Principal", "#14b8a6", "olts"),
    ("GPON Core", "#0284c7", "olts"),
    ("Distribución OLT", "#8b5cf6", "olts"),
    # ODFs
    ("ODF Feeder", "#0ea5e9", "odfs"),
    ("ODF Distribución", "#10b981", "odfs"),
    ("Troncal ODF", "#6366f1", "odfs"),
    # Switches
    ("Switch Agregación", "#3b82f6", "switches"),
    ("Core Metro", "#f59e0b", "switches"),
    ("Uplink 10G", "#ec4899", "switches"),
    # Postes
    ("Poste Madera", "#d97706", "postes"),
    ("Poste Concreto", "#64748b", "postes"),
    ("Poste Metal", "#0284c7", "postes"),
    # Ductos
    ("Ducto Troncal", "#475569", "ductos"),
    ("Subterráneo 4\"", "#334155", "ductos"),
    # Puertos de Splitter
    ("Puerto PON", "#10b981", "puertos_splitter"),
    ("Puerto Salida", "#0284c7", "puertos_splitter"),
    # Clientes / Inmuebles
    ("Cliente Residencial", "#10b981", "clientes"),
    ("Cliente Corporativo", "#8b5cf6", "clientes"),
]

def _sembrar_defaults(db: Session, proyecto_id: int, tenant_id: int, grupo: Optional[str] = None):
    existentes = {
        e.nombre.strip().lower()
        for e in db.query(FtthEtiqueta).filter(FtthEtiqueta.tenant_id == tenant_id).all()
    }
    agregados = False
    for nom, col, grp in DEFAULTS_ETIQUETAS:
        if grupo and grp.lower() != grupo.lower():
            continue
        if nom.strip().lower() not in existentes:
            try:
                db.add(FtthEtiqueta(
                    proyecto_id=proyecto_id,
                    tenant_id=tenant_id,
                    nombre=nom,
                    color=col,
                    grupo=grp,
                ))
                db.flush()
                existentes.add(nom.strip().lower())
                agregados = True
            except Exception:
                db.rollback()
    if agregados:
        try:
            db.commit()
        except Exception:
            db.rollback()

class EtiquetaCreate(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=100)
    color: Optional[str] = Field(default="#0284c7", max_length=20)
    grupo: Optional[str] = Field(default="cables", max_length=50)
    proyecto_id: Optional[int] = 1

class EtiquetaUpdate(BaseModel):
    nombre: Optional[str] = None
    color: Optional[str] = None
    grupo: Optional[str] = None

class EtiquetaResponse(BaseModel):
    id: int
    proyecto_id: int
    grupo: str
    nombre: str
    color: Optional[str] = "#0284c7"
    creado_en: Optional[str] = None

    class Config:
        from_attributes = True

@router.get("", response_model=List[dict])
def listar_etiquetas(
    proyecto_id: Optional[int] = 1,
    grupo: Optional[str] = Query(None, description="Filtrar por grupo: cables, splitters, cajas, armarios, postes, ductos, etc."),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    pid = proyecto_id or 1
    proyecto_del_tenant(db, pid, usuario)
    tid = _tenant(usuario)

    total = db.query(FtthEtiqueta).filter(FtthEtiqueta.tenant_id == tid).count()
    if total == 0:
        _sembrar_defaults(db, pid, tid)

    # Etiquetas propias del tenant + catálogo base compartido (tenant 1, proyecto 1).
    if tid == 1:
        query = db.query(FtthEtiqueta).filter(FtthEtiqueta.tenant_id == 1)
    else:
        query = db.query(FtthEtiqueta).filter(
            (FtthEtiqueta.tenant_id == tid)
            | (
                (FtthEtiqueta.tenant_id == 1)
                & (FtthEtiqueta.proyecto_id == 1)
            )
        )
    query = query.filter(
        (FtthEtiqueta.proyecto_id == pid)
        | (FtthEtiqueta.proyecto_id == 1)
        | (FtthEtiqueta.proyecto_id.is_(None))
    )
    if grupo:
        grupos_lista = [g.strip().lower() for g in grupo.split(",") if g.strip()]
        if len(grupos_lista) == 1:
            grp_norm = grupos_lista[0]
            query = query.filter((FtthEtiqueta.grupo == grp_norm) | (FtthEtiqueta.grupo == "general"))
        elif len(grupos_lista) > 1:
            query = query.filter((FtthEtiqueta.grupo.in_(grupos_lista)) | (FtthEtiqueta.grupo == "general"))
    
    etiquetas = query.order_by(FtthEtiqueta.grupo, FtthEtiqueta.nombre).all()
    
    # Deduplicar por nombre (preferir el del proyecto activo si coincide)
    dedup = {}
    for e in etiquetas:
        key = e.nombre.strip().lower()
        if key not in dedup or e.proyecto_id == pid:
            dedup[key] = e

    return [
        {
            "id": e.id,
            "proyecto_id": e.proyecto_id,
            "grupo": e.grupo or "cables",
            "nombre": e.nombre,
            "color": e.color or "#0284c7",
            "creado_en": str(e.creado_en) if e.creado_en else None
        }
        for e in dedup.values()
    ]

@router.post("", response_model=dict)
def crear_etiqueta(payload: EtiquetaCreate, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    nombre_limpio = payload.nombre.strip()
    if not nombre_limpio:
        raise HTTPException(400, "El nombre de la etiqueta no puede estar vacío.")

    pid = payload.proyecto_id or 1
    proyecto_del_tenant(db, pid, usuario)
    tid = _tenant(usuario)

    grupo_limpio = (payload.grupo or "cables").lower().strip()

    # Buscar si ya existe por nombre dentro del tenant.
    existente = (
        db.query(FtthEtiqueta)
        .filter(
            FtthEtiqueta.tenant_id == tid,
            FtthEtiqueta.nombre.ilike(nombre_limpio),
        )
        .first()
    )
    if existente:
        modificado = False
        if payload.color and payload.color != existente.color:
            existente.color = payload.color
            modificado = True
        if payload.grupo and payload.grupo.lower() != (existente.grupo or "").lower():
            existente.grupo = grupo_limpio
            modificado = True
        if modificado:
            db.commit()
            db.refresh(existente)
        return {
            "id": existente.id,
            "proyecto_id": existente.proyecto_id,
            "grupo": existente.grupo,
            "nombre": existente.nombre,
            "color": existente.color or "#0284c7",
            "creado_en": str(existente.creado_en) if existente.creado_en else None
        }
        
    color_val = payload.color or "#0284c7"
    nueva = FtthEtiqueta(
        proyecto_id=pid,
        tenant_id=tid,
        grupo=grupo_limpio,
        nombre=nombre_limpio,
        color=color_val
    )
    try:
        db.add(nueva)
        db.commit()
        db.refresh(nueva)
    except Exception:
        db.rollback()
        existente = (
            db.query(FtthEtiqueta)
            .filter(FtthEtiqueta.tenant_id == tid, FtthEtiqueta.nombre.ilike(nombre_limpio))
            .first()
        )
        if existente:
            return {
                "id": existente.id,
                "proyecto_id": existente.proyecto_id,
                "grupo": existente.grupo,
                "nombre": existente.nombre,
                "color": existente.color or "#0284c7",
                "creado_en": str(existente.creado_en) if existente.creado_en else None
            }
        raise HTTPException(500, "No se pudo registrar la etiqueta.")
    return {
        "id": nueva.id,
        "proyecto_id": nueva.proyecto_id,
        "grupo": nueva.grupo,
        "nombre": nueva.nombre,
        "color": nueva.color or "#0284c7",
        "creado_en": str(nueva.creado_en) if nueva.creado_en else None
    }

@router.patch("/{etiqueta_id}", response_model=dict)
def actualizar_etiqueta(etiqueta_id: int, payload: EtiquetaUpdate, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    tid = _tenant(usuario)
    e = (
        db.query(FtthEtiqueta)
        .filter(FtthEtiqueta.id == etiqueta_id, FtthEtiqueta.tenant_id == tid)
        .first()
    )
    if not e:
        raise HTTPException(404, "Etiqueta no encontrada")
    
    nombre_anterior = e.nombre
    color_anterior = e.color or "#0284c7"
    
    nombre_cambio = False
    color_cambio = False
    nuevo_nombre = nombre_anterior
    nuevo_color = color_anterior

    if payload.nombre is not None:
        nom = payload.nombre.strip()
        if nom and nom != nombre_anterior:
            nuevo_nombre = nom
            e.nombre = nom
            nombre_cambio = True

    if payload.color is not None and payload.color != color_anterior:
        nuevo_color = payload.color
        e.color = payload.color
        color_cambio = True

    if payload.grupo is not None:
        e.grupo = payload.grupo.lower().strip()

    elementos_afectados = 0
    dispositivos_afectados = 0

    if nombre_cambio or color_cambio:
        # 1. Propagación en cascada SOLO en los elementos del tenant.
        elementos = (
            db.query(FtthElemento)
            .filter(FtthElemento.tenant_id == tid)
            .all()
        )
        for elem in elementos:
            props = dict(elem.propiedades_instancia or {})
            modificado = False

            etiquetas_arr = list(props.get("etiquetas") or [])
            if nombre_cambio and nombre_anterior in etiquetas_arr:
                etiquetas_arr = [nuevo_nombre if t == nombre_anterior else t for t in etiquetas_arr]
                props["etiquetas"] = etiquetas_arr
                modificado = True

            if nombre_cambio and props.get("etiqueta") == nombre_anterior:
                props["etiqueta"] = nuevo_nombre
                modificado = True

            colores_map = dict(props.get("etiquetas_colores") or {})
            if nombre_anterior in colores_map:
                del colores_map[nombre_anterior]
                colores_map[nuevo_nombre] = nuevo_color
                props["etiquetas_colores"] = colores_map
                modificado = True
            elif nuevo_nombre in etiquetas_arr:
                colores_map[nuevo_nombre] = nuevo_color
                props["etiquetas_colores"] = colores_map
                modificado = True

            if modificado:
                elem.propiedades_instancia = props
                flag_modified(elem, "propiedades_instancia")
                elementos_afectados += 1

        # 2. Propagación en cascada en dispositivos de los proyectos del tenant.
        proyectos_tenant = db.query(MapProject.id).filter(MapProject.tenant_id == tid)
        dispositivos = (
            db.query(FtthDispositivo)
            .filter(FtthDispositivo.proyecto_id.in_(proyectos_tenant))
            .all()
        )
        for disp in dispositivos:
            props = dict(disp.propiedades or {})
            modificado = False

            etiquetas_arr = list(props.get("etiquetas") or [])
            if nombre_cambio and nombre_anterior in etiquetas_arr:
                etiquetas_arr = [nuevo_nombre if t == nombre_anterior else t for t in etiquetas_arr]
                props["etiquetas"] = etiquetas_arr
                modificado = True

            if nombre_cambio and props.get("etiqueta") == nombre_anterior:
                props["etiqueta"] = nuevo_nombre
                modificado = True

            colores_map = dict(props.get("etiquetas_colores") or {})
            if nombre_anterior in colores_map:
                del colores_map[nombre_anterior]
                colores_map[nuevo_nombre] = nuevo_color
                props["etiquetas_colores"] = colores_map
                modificado = True
            elif nuevo_nombre in etiquetas_arr:
                colores_map[nuevo_nombre] = nuevo_color
                props["etiquetas_colores"] = colores_map
                modificado = True

            if modificado:
                disp.propiedades = props
                flag_modified(disp, "propiedades")
                dispositivos_afectados += 1

    db.commit()
    db.refresh(e)
    return {
        "id": e.id,
        "proyecto_id": e.proyecto_id,
        "grupo": e.grupo,
        "nombre": e.nombre,
        "color": e.color or "#0284c7",
        "creado_en": str(e.creado_en) if e.creado_en else None,
        "elementos_actualizados": elementos_afectados,
        "dispositivos_actualizados": dispositivos_afectados
    }

@router.delete("/{etiqueta_id}")
def eliminar_etiqueta(etiqueta_id: int, db: Session = Depends(get_db), usuario=Depends(usuario_actual)):
    e = (
        db.query(FtthEtiqueta)
        .filter(FtthEtiqueta.id == etiqueta_id, FtthEtiqueta.tenant_id == _tenant(usuario))
        .first()
    )
    if not e:
        raise HTTPException(404, "Etiqueta no encontrada")
    db.delete(e)
    db.commit()
    return {"status": "ok", "eliminado": etiqueta_id}
