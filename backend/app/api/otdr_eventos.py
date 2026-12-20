"""API de incidencias/eventos OTDR y exportación para técnicos de campo.

- Persiste la falla localizada sobre el mapa (coordenadas, distancia, atenuación,
  cable, postes de referencia y ruta recorrida).
- Expone listado/detalle/edición para la futura app móvil y despacho.
- Exporta la incidencia como KML/KMZ (Google Earth, Avenza, OsmAnd) o GeoJSON
  (apps móviles / SIG).
"""
from __future__ import annotations

import io
import json
import math
import zipfile
from datetime import datetime
from typing import Any, Dict, List, Optional
from xml.sax.saxutils import escape as xml_escape

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import require_roles, usuario_actual
from app.database import get_db
from app.models.ftth_models import FtthElemento
from app.models.otdr_eventos import EventoOtdr
from app.tenant import proyecto_del_tenant, tenant_de

router = APIRouter(prefix="/api/otdr/eventos", tags=["otdr"])

puede_escribir = require_roles("admin", "ingeniero", "supervisor", "tecnico")

ESTADOS = ("abierto", "en_revision", "en_reparacion", "resuelto", "descartado")
ESTADO_LABEL = {
    "abierto": "Abierto",
    "en_revision": "En revisión",
    "en_reparacion": "En reparación",
    "resuelto": "Resuelto",
    "descartado": "Descartado",
}
SEVERIDADES = ("baja", "media", "alta", "critica")


class EventoOtdrCreate(BaseModel):
    proyecto_id: int
    cable_id: Optional[int] = None
    cable_nombre: str
    distancia_m: float
    longitud_cable_m: Optional[float] = None
    lat: float
    lon: float
    atenuacion_estimada_db: float = 0.0
    ubicacion_descripcion: Optional[str] = None
    poste_prev_id: Optional[int] = None
    poste_next_id: Optional[int] = None
    ruta: List[List[float]] = []
    referencia: Dict[str, Any] = {}
    tipo: str = "posible_falla_corte"
    severidad: str = "alta"
    origen: str = "otdr"
    notas: Optional[str] = None
    responsable: Optional[str] = None


class EventoOtdrUpdate(BaseModel):
    estado: Optional[str] = None
    severidad: Optional[str] = None
    tipo: Optional[str] = None
    notas: Optional[str] = None
    responsable: Optional[str] = None


def _load_json(raw: Optional[str], fallback: Any) -> Any:
    try:
        valor = json.loads(raw or "")
        if isinstance(fallback, dict) and not isinstance(valor, dict):
            return fallback
        if isinstance(fallback, list) and not isinstance(valor, list):
            return fallback
        return valor
    except (TypeError, ValueError):
        return fallback


def _serializar_evento(e: EventoOtdr) -> dict:
    referencia = _load_json(e.referencia_json, {})
    ruta = _load_json(e.ruta_json, [])
    return {
        "id": e.id,
        "proyecto_id": e.proyecto_id,
        "codigo": e.codigo,
        "cable_id": e.cable_id,
        "cable_nombre": e.cable_nombre,
        "tipo": e.tipo,
        "severidad": e.severidad,
        "estado": e.estado,
        "estado_label": ESTADO_LABEL.get(e.estado, e.estado),
        "distancia_m": e.distancia_m,
        "longitud_cable_m": e.longitud_cable_m,
        "lat": e.lat,
        "lon": e.lon,
        "coordenadas": {"lat": e.lat, "lon": e.lon},
        "atenuacion_estimada_db": e.atenuacion_estimada_db,
        "ubicacion_descripcion": e.ubicacion_descripcion,
        "poste_prev_id": e.poste_prev_id,
        "poste_next_id": e.poste_next_id,
        "referencia": referencia,
        "ruta": ruta,
        "origen": e.origen,
        "notas": e.notas,
        "responsable": e.responsable,
        "creado_por": e.creado_por,
        "creado_en": e.creado_en.isoformat() if e.creado_en else None,
        "actualizado_en": e.actualizado_en.isoformat() if e.actualizado_en else None,
    }


def _siguiente_codigo(db: Session, proyecto_id: int) -> str:
    n = (
        db.query(func.count(EventoOtdr.id))
        .filter(EventoOtdr.proyecto_id == proyecto_id)
        .scalar()
        or 0
    )
    while True:
        n += 1
        codigo = f"EV-OTDR-{proyecto_id}-{n:04d}"
        existe = (
            db.query(EventoOtdr.id)
            .filter(
                EventoOtdr.proyecto_id == proyecto_id,
                EventoOtdr.codigo == codigo,
            )
            .first()
        )
        if not existe:
            return codigo


def _elemento_proyecto(
    db: Session,
    elemento_id: Optional[int],
    proyecto_id: int,
    tenant_id: int,
) -> Optional[FtthElemento]:
    if elemento_id is None:
        return None
    el = (
        db.query(FtthElemento)
        .filter(
            FtthElemento.id == elemento_id,
            FtthElemento.proyecto_id == proyecto_id,
            FtthElemento.tenant_id == tenant_id,
        )
        .first()
    )
    if not el:
        raise HTTPException(
            status_code=400,
            detail=f"El elemento #{elemento_id} no pertenece al proyecto.",
        )
    return el


def _normalizar_ruta(ruta: List[List[float]]) -> list[list[float]]:
    salida: list[list[float]] = []
    for punto in ruta or []:
        if not isinstance(punto, (list, tuple)) or len(punto) < 2:
            continue
        try:
            lon = float(punto[0])
            lat = float(punto[1])
        except (TypeError, ValueError):
            continue
        if not (math.isfinite(lon) and math.isfinite(lat)):
            continue
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            continue
        salida.append([round(lon, 7), round(lat, 7)])
    return salida


def _obtener_evento(db: Session, evento_id: int, usuario) -> EventoOtdr:
    e = (
        db.query(EventoOtdr)
        .filter(
            EventoOtdr.id == evento_id,
            EventoOtdr.tenant_id == tenant_de(usuario),
        )
        .first()
    )
    if not e:
        raise HTTPException(status_code=404, detail="Evento OTDR no encontrado.")
    return e


@router.get("", summary="Listar eventos/fallas OTDR del proyecto")
def listar_eventos(
    proyecto_id: int,
    response: Response,
    estado: Optional[str] = None,
    cable_id: Optional[int] = None,
    limite: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    proyecto_del_tenant(db, proyecto_id, usuario)
    q = db.query(EventoOtdr).filter(
        EventoOtdr.proyecto_id == proyecto_id,
        EventoOtdr.tenant_id == tenant_de(usuario),
    )
    if estado:
        q = q.filter(EventoOtdr.estado == estado.strip().lower())
    if cable_id is not None:
        q = q.filter(EventoOtdr.cable_id == cable_id)
    total = q.count()
    filas = (
        q.order_by(EventoOtdr.creado_en.desc(), EventoOtdr.id.desc())
        .offset(offset)
        .limit(limite)
        .all()
    )
    response.headers["X-Total-Count"] = str(total)
    response.headers["X-Limit"] = str(limite)
    response.headers["X-Offset"] = str(offset)
    return [_serializar_evento(e) for e in filas]


@router.post("", summary="Registrar incidencia/falla OTDR")
def crear_evento(
    datos: EventoOtdrCreate,
    db: Session = Depends(get_db),
    usuario=Depends(puede_escribir),
):
    proyecto_del_tenant(db, datos.proyecto_id, usuario)
    tenant_id = tenant_de(usuario)

    cable_nombre = (datos.cable_nombre or "").strip()
    if not cable_nombre:
        raise HTTPException(status_code=400, detail="El nombre del cable es obligatorio.")

    valores = {
        "distancia_m": float(datos.distancia_m),
        "lat": float(datos.lat),
        "lon": float(datos.lon),
        "atenuacion_estimada_db": float(datos.atenuacion_estimada_db or 0.0),
    }
    for campo, valor in valores.items():
        if not math.isfinite(valor):
            raise HTTPException(status_code=400, detail=f"Valor inválido en {campo}.")
    if valores["distancia_m"] < 0:
        raise HTTPException(status_code=400, detail="La distancia no puede ser negativa.")
    if not (-90 <= valores["lat"] <= 90 and -180 <= valores["lon"] <= 180):
        raise HTTPException(status_code=400, detail="Coordenadas fuera de rango.")
    if datos.longitud_cable_m is not None:
        if not math.isfinite(float(datos.longitud_cable_m)) or float(datos.longitud_cable_m) < 0:
            raise HTTPException(status_code=400, detail="Longitud de cable inválida.")

    cable = _elemento_proyecto(db, datos.cable_id, datos.proyecto_id, tenant_id)
    poste_prev = _elemento_proyecto(db, datos.poste_prev_id, datos.proyecto_id, tenant_id)
    poste_next = _elemento_proyecto(db, datos.poste_next_id, datos.proyecto_id, tenant_id)

    severidad = (datos.severidad or "alta").strip().lower()
    if severidad not in SEVERIDADES:
        severidad = "alta"

    e = EventoOtdr(
        tenant_id=tenant_id,
        proyecto_id=datos.proyecto_id,
        codigo=_siguiente_codigo(db, datos.proyecto_id),
        cable_id=cable.id if cable else None,
        cable_nombre=cable_nombre[:200],
        tipo=(datos.tipo or "posible_falla_corte").strip().lower()[:40] or "posible_falla_corte",
        severidad=severidad,
        estado="abierto",
        distancia_m=round(valores["distancia_m"], 3),
        longitud_cable_m=(
            round(float(datos.longitud_cable_m), 3)
            if datos.longitud_cable_m is not None
            else None
        ),
        lat=round(valores["lat"], 7),
        lon=round(valores["lon"], 7),
        atenuacion_estimada_db=round(valores["atenuacion_estimada_db"], 4),
        ubicacion_descripcion=(datos.ubicacion_descripcion or "").strip() or None,
        poste_prev_id=poste_prev.id if poste_prev else None,
        poste_next_id=poste_next.id if poste_next else None,
        referencia_json=json.dumps(datos.referencia or {}, ensure_ascii=False, default=str),
        ruta_json=json.dumps(_normalizar_ruta(datos.ruta), ensure_ascii=False),
        origen=(datos.origen or "otdr").strip().lower()[:30] or "otdr",
        notas=(datos.notas or "").strip() or None,
        responsable=(datos.responsable or "").strip() or None,
        creado_por=(
            getattr(usuario, "nombre", None)
            or getattr(usuario, "username", None)
            or "sistema"
        ),
    )
    db.add(e)
    db.commit()
    db.refresh(e)
    return _serializar_evento(e)


@router.get("/{evento_id}", summary="Detalle de un evento OTDR")
def obtener_evento(
    evento_id: int,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    return _serializar_evento(_obtener_evento(db, evento_id, usuario))


@router.patch("/{evento_id}", summary="Actualizar seguimiento del evento OTDR")
def actualizar_evento(
    evento_id: int,
    datos: EventoOtdrUpdate,
    db: Session = Depends(get_db),
    usuario=Depends(puede_escribir),
):
    e = _obtener_evento(db, evento_id, usuario)
    if datos.estado is not None:
        estado = datos.estado.strip().lower()
        if estado not in ESTADOS:
            raise HTTPException(
                status_code=400,
                detail=f"Estado inválido. Usa uno de: {', '.join(ESTADOS)}.",
            )
        e.estado = estado
    if datos.severidad is not None:
        severidad = datos.severidad.strip().lower()
        if severidad not in SEVERIDADES:
            raise HTTPException(
                status_code=400,
                detail=f"Severidad inválida. Usa una de: {', '.join(SEVERIDADES)}.",
            )
        e.severidad = severidad
    if datos.tipo is not None:
        e.tipo = datos.tipo.strip().lower()[:40] or e.tipo
    if datos.notas is not None:
        e.notas = datos.notas.strip() or None
    if datos.responsable is not None:
        e.responsable = datos.responsable.strip() or None
    e.actualizado_en = datetime.now()
    db.commit()
    db.refresh(e)
    return _serializar_evento(e)


def _fmt_m(valor: Optional[float]) -> str:
    if valor is None:
        return "—"
    return f"{float(valor):.1f} m"


def _referencia_lineas(e: EventoOtdr, ref: Dict[str, Any]) -> list[str]:
    lineas: list[str] = []

    def etiqueta_nodo(nodo: Any) -> str:
        if not isinstance(nodo, dict):
            return ""
        etiqueta = str(nodo.get("etiqueta") or nodo.get("nombre") or "").strip()
        cat = str(nodo.get("categoria") or "").strip()
        numero = nodo.get("numero")
        if not etiqueta:
            etiqueta = cat or "Nodo"
        if numero is not None and "#" not in etiqueta:
            etiqueta = f"{etiqueta} #{numero}"
        return etiqueta

    extremo_a = etiqueta_nodo(ref.get("extremoA"))
    extremo_b = etiqueta_nodo(ref.get("extremoB"))
    if extremo_a or extremo_b:
        lineas.append(
            f"Tramo del cable: {extremo_a or 'Inicio'} → {extremo_b or 'Fin'}"
        )
    inicio = etiqueta_nodo(ref.get("extremoInicio"))
    fin = etiqueta_nodo(ref.get("extremoFin"))
    if inicio or fin:
        lineas.append(
            f"Origen de medición: {inicio or 'Inicio'} hacia {fin or 'Fin'}"
        )
    desde = etiqueta_nodo(ref.get("medicionDesde"))
    if desde:
        lineas.append(f"Otro extremo del tramo: {desde}")

    def linea_poste(nombre: str, nodo: Any) -> None:
        if not isinstance(nodo, dict) or not nodo:
            return
        etiqueta = etiqueta_nodo(nodo) or nombre
        dist = nodo.get("distanciaM", nodo.get("distancia_m"))
        if dist is not None:
            lineas.append(f"{nombre}: {etiqueta} (a {float(dist):.1f} m)")
        else:
            lineas.append(f"{nombre}: {etiqueta}")

    linea_poste("Poste anterior", ref.get("postePrev"))
    linea_poste("Poste siguiente", ref.get("posteNext"))
    return lineas


def _descripcion_evento(e: EventoOtdr) -> str:
    ref = _load_json(e.referencia_json, {})
    lineas = [
        f"Código de incidencia: {e.codigo}",
        f"Estado: {ESTADO_LABEL.get(e.estado, e.estado)} | Severidad: {e.severidad}",
        f"Cable: {e.cable_nombre}" + (f" (#{e.cable_id})" if e.cable_id else ""),
        f"Distancia del evento: {_fmt_m(e.distancia_m)} ({e.distancia_m / 1000.0:.3f} km)",
        f"Longitud total del cable: {_fmt_m(e.longitud_cable_m)}",
        f"Atenuación teórica estimada: -{e.atenuacion_estimada_db:.2f} dB",
        f"Ubicación: {e.ubicacion_descripcion or 'No especificada'}",
        f"Coordenadas: {e.lat:.7f}, {e.lon:.7f} (lat, lon)",
    ]
    lineas.extend(_referencia_lineas(e, ref))
    if e.notas:
        lineas.append(f"Notas: {e.notas}")
    if e.responsable:
        lineas.append(f"Responsable: {e.responsable}")
    if e.creado_en:
        lineas.append(f"Registrado: {e.creado_en.isoformat(timespec='seconds')}")
    return "\n".join(lineas)


def _kml_evento(e: EventoOtdr) -> str:
    ref = _load_json(e.referencia_json, {})
    ruta = _load_json(e.ruta_json, [])
    nombre = xml_escape(f"Posible falla / corte · {e.cable_nombre} · {_fmt_m(e.distancia_m)}")
    descripcion = xml_escape(_descripcion_evento(e))
    partes = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>',
        f"<name>{xml_escape(e.codigo)} - Falla OTDR</name>",
        "<open>1</open>",
        '<Style id="fallaOt"><IconStyle><color>ff1a1ae5</color><scale>1.15</scale>'
        "<Icon><href>http://maps.google.com/mapfiles/kml/shapes/cross-hairs.png</href></Icon>"
        "</IconStyle><LabelStyle><scale>1</scale></LabelStyle></Style>",
        '<Style id="trazaOt"><LineStyle><color>ff1a1ae5</color><width>4</width></LineStyle></Style>',
        f"<Placemark><name>{nombre}</name><description>{descripcion}</description>",
        "<styleUrl>#fallaOt</styleUrl>",
        f"<Point><coordinates>{e.lon:.7f},{e.lat:.7f},0</coordinates></Point></Placemark>",
    ]
    puntos = _normalizar_ruta(ruta) if isinstance(ruta, list) else []
    if len(puntos) >= 2:
        coords = " ".join(f"{p[0]:.7f},{p[1]:.7f},0" for p in puntos)
        partes.append(
            "<Placemark>"
            f"<name>Traza OTDR · {xml_escape(e.codigo)}</name>"
            "<description>Recorrido medido desde el origen del OTDR hasta el evento.</description>"
            "<styleUrl>#trazaOt</styleUrl>"
            f"<LineString><tessellate>1</tessellate><coordinates>{coords}</coordinates></LineString>"
            "</Placemark>"
        )
    partes.append(
        f"<LookAt><longitude>{e.lon:.7f}</longitude><latitude>{e.lat:.7f}</latitude>"
        "<altitude>0</altitude><range>450</range><tilt>0</tilt><heading>0</heading></LookAt>"
    )
    partes.append("</Document></kml>")
    return "\n".join(partes)


def _geojson_evento(e: EventoOtdr) -> dict:
    ruta = _load_json(e.ruta_json, [])
    props = {
        "id": e.id,
        "codigo": e.codigo,
        "tipo": e.tipo,
        "severidad": e.severidad,
        "estado": e.estado,
        "estado_label": ESTADO_LABEL.get(e.estado, e.estado),
        "cable_id": e.cable_id,
        "cable_nombre": e.cable_nombre,
        "distancia_m": e.distancia_m,
        "longitud_cable_m": e.longitud_cable_m,
        "atenuacion_estimada_db": e.atenuacion_estimada_db,
        "ubicacion_descripcion": e.ubicacion_descripcion,
        "referencia": _load_json(e.referencia_json, {}),
        "notas": e.notas,
        "responsable": e.responsable,
        "creado_en": e.creado_en.isoformat() if e.creado_en else None,
    }
    features: list[dict] = [
        {
            "type": "Feature",
            "id": f"evento-{e.id}",
            "geometry": {"type": "Point", "coordinates": [e.lon, e.lat]},
            "properties": props,
        }
    ]
    puntos = _normalizar_ruta(ruta) if isinstance(ruta, list) else []
    if len(puntos) >= 2:
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "LineString", "coordinates": puntos},
                "properties": {
                    "evento_id": e.id,
                    "codigo": e.codigo,
                    "tipo": "traza_otdr",
                },
            }
        )
    return {"type": "FeatureCollection", "features": features}


def _kmz(kml: str) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as paquete:
        paquete.writestr("doc.kml", kml.encode("utf-8"))
    return buffer.getvalue()


def _descarga(contenido: str | bytes, media_type: str, nombre: str) -> Response:
    return Response(
        content=contenido,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{nombre}"'},
    )


@router.get("/{evento_id}/export", summary="Exportar evento OTDR (KML/KMZ/GeoJSON)")
def exportar_evento(
    evento_id: int,
    formato: str = Query(default="kml"),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    e = _obtener_evento(db, evento_id, usuario)
    fmt = (formato or "kml").strip().lower()
    if fmt == "geojson":
        return _descarga(
            json.dumps(_geojson_evento(e), ensure_ascii=False),
            "application/geo+json",
            f"{e.codigo}.geojson",
        )
    if fmt == "kml":
        return _descarga(
            _kml_evento(e),
            "application/vnd.google-earth.kml+xml",
            f"{e.codigo}.kml",
        )
    if fmt == "kmz":
        return _descarga(
            _kmz(_kml_evento(e)),
            "application/vnd.google-earth.kmz",
            f"{e.codigo}.kmz",
        )
    raise HTTPException(
        status_code=400,
        detail="Formato no soportado. Usa kml, kmz o geojson.",
    )
