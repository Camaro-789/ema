from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from app.database import get_db
import app.models.ftth_models as models
import app.models.ftth_logica as logica
from app.domain import espacial
from app.domain import estados
from app.domain import ramas
from app.auth import ip_de, registrar_auditoria, usuario_actual
from app.models.auth import Auditoria
from app.tenant import elemento_del_tenant, proyecto_del_tenant, tenant_de
from app.domain.webhooks import encolar_evento
import json

router = APIRouter(prefix="/api/elementos", tags=["ftth-elementos"])


def _entero(valor):
    """Entero desde un valor de formulario/JSON, o None si no lo es."""
    try:
        return int(float(valor))
    except (TypeError, ValueError):
        return None

class ElementoBase(BaseModel):
    proyecto_id: int
    tipo_id: int
    categoria: str
    lat: Optional[float] = None
    lon: Optional[float] = None
    coords_json: Optional[List[List[float]]] = None
    poste_ref_id: Optional[int] = None
    propiedades_instancia: Dict[str, Any] = {}

class ElementoCreate(ElementoBase):
    pass

@router.post("/", summary="Crear un elemento unificado")
def crear_elemento(
    payload: ElementoCreate,
    request: Request,
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    # Validar el tipo ANTES de insertar: si la plantilla no existe (fue borrada),
    # antes se guardaba la fila huérfana y luego reventaba con AttributeError (500).
    proyecto_del_tenant(db, payload.proyecto_id, usuario)
    db_tipo = db.query(models.FtthTipo).filter(
        models.FtthTipo.id == payload.tipo_id,
        models.FtthTipo.proyecto_id == payload.proyecto_id,
    ).first()
    if not db_tipo:
        raise HTTPException(
            status_code=400,
            detail=f"El tipo_id {payload.tipo_id} no existe (plantilla eliminada). Elige o crea otra plantilla.",
        )
    if not ramas.misma_rama(db_tipo.categoria, payload.categoria):
        raise HTTPException(
            status_code=400,
            detail=(
                f"La plantilla '{db_tipo.nombre_id}' pertenece a la rama "
                f"'{ramas.rama_categoria(db_tipo.categoria)}' y no corresponde a "
                f"la categoría '{payload.categoria}'."
            ),
        )

    # La creación en sí (número visible, geometría armada desde la ruta, postes
    # deducidos y materialización de los hilos si es cable) vive en
    # `logica.crear_elemento_en_db`: la comparte con la DIVISIÓN de un cable, que
    # crea sus dos cables por este MISMO camino.
    nuevo = logica.crear_elemento_en_db(
        db,
        proyecto_id=payload.proyecto_id,
        tipo_id=payload.tipo_id,
        categoria=payload.categoria,
        lat=payload.lat,
        lon=payload.lon,
        coords_json=payload.coords_json,
        poste_ref_id=payload.poste_ref_id,
        propiedades_instancia=estados.normalizar_propiedades(
            payload.categoria, payload.propiedades_instancia
        ),
        commit=True,
    )
    nuevo.tenant_id = tenant_de(usuario)
    db.commit()
    db.refresh(nuevo)

    encolar_evento(db, tenant_de(usuario), "elemento.creado", {
        "id": nuevo.id,
        "proyecto_id": payload.proyecto_id,
        "categoria": payload.categoria,
    })
    db.commit()

    # La creación no lleva id en la URL, así que el middleware no puede
    # asociarla al elemento. Se registra aquí para que el historial la muestre.
    if getattr(usuario, "id", 0):
        registrar_auditoria(
            db,
            accion="crear_elemento",
            usuario=usuario,
            entidad="elementos",
            entidad_id=nuevo.id,
            metodo="POST",
            ruta="/api/elementos/",
            estado=201,
            ip=ip_de(request),
            detalle={"categoria": payload.categoria, "tipo_id": payload.tipo_id},
        )
        db.commit()

    return feature_from_elemento(nuevo, db_tipo)

@router.get("/todos", summary="Obtener todos los elementos en GeoJSON")
def obtener_todos(
    proyecto_id: int,
    response: Response,
    categoria: Optional[str] = Query(default=None, description="Filtrar por categoría exacta (sin distinguir mayúsculas)."),
    bbox: Optional[str] = Query(default=None, description="Filtro espacial: min_lon,min_lat,max_lon,max_lat."),
    limite: Optional[int] = Query(default=None, ge=1, le=5000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    usuario=Depends(usuario_actual),
):
    proyecto_del_tenant(db, proyecto_id, usuario)
    try:
        bbox_val = espacial.parse_bbox(bbox)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    categoria_norm = (categoria or "").strip().lower() or None

    consulta = db.query(models.FtthElemento).filter(
        models.FtthElemento.proyecto_id == proyecto_id
    )
    if categoria_norm:
        consulta = consulta.filter(
            func.lower(models.FtthElemento.categoria) == categoria_norm
        )
    # Orden estable para paginación determinista por id.
    consulta = consulta.order_by(models.FtthElemento.id.asc())

    if bbox_val and espacial.es_postgis(db):
        # PostgreSQL + PostGIS: usa el índice GiST de la migración 0021.
        consulta = espacial.aplicar_filtro_bbox_postgis(consulta, bbox_val)
        total = consulta.count()
        if limite is not None:
            consulta = consulta.offset(offset).limit(limite)
        elif offset:
            consulta = consulta.offset(offset)
        elementos = consulta.all()
    elif bbox_val:
        # Fallback (SQLite/desarrollo): filtra en memoria antes de paginar.
        candidatos = consulta.all()
        filtrados = [
            el for el in candidatos
            if espacial.elemento_intersecta_bbox(el, bbox_val)
        ]
        elementos, total = espacial.paginar_lista(filtrados, limite, offset)
    else:
        total = consulta.count()
        if limite is not None:
            consulta = consulta.offset(offset).limit(limite)
        elif offset:
            consulta = consulta.offset(offset)
        elementos = consulta.all()

    # Pre-cargar tipos para armar features ricas
    tipos_dict = {t.id: t for t in db.query(models.FtthTipo).filter(models.FtthTipo.proyecto_id == proyecto_id).all()}

    features = []
    # IMPORTANTE: se incluyen tambien los elementos cuya plantilla fue eliminada.
    # Antes se omitian (if t:) y quedaban invisibles en el mapa para siempre.
    for el in elementos:
        features.append(feature_from_elemento(el, tipos_dict.get(el.tipo_id)))

    hay_mas = bool(limite is not None and (offset + len(features)) < total)
    response.headers["X-Total-Count"] = str(total)
    response.headers["X-Limit"] = "" if limite is None else str(limite)
    response.headers["X-Offset"] = str(offset)
    return {
        "type": "FeatureCollection",
        "features": features,
        "total": total,
        "limite": limite,
        "offset": offset,
        "hay_mas": hay_mas,
        "categoria": categoria_norm,
        "bbox": list(bbox_val) if bbox_val else None,
    }


@router.get("/{elem_id}", summary="Obtener UN elemento como Feature GeoJSON")
def obtener_elemento(elem_id: int, db: Session = Depends(get_db),
                     usuario=Depends(usuario_actual)):
    """Feature completa de un elemento, con la MISMA forma que las de /todos.

    Lo usan el botón «Propiedades» del diagrama y el respaldo del inspector de
    fibra. Es la fuente CANÓNICA: la geometría que trae un evento de capa del
    mapa viene recortada por teselas, así que el cliente no puede deducir nada
    de ella (por dónde pasa un cable, por ejemplo).

    El prefijo del router es /api/elementos, así que la ruta servida es
    GET /api/elementos/{elem_id}. Se declara DESPUÉS de /todos a propósito:
    FastAPI compara en orden de declaración y esa ruta debe seguir ganando.
    """
    el = elemento_del_tenant(db, elem_id, usuario)
    tipo = db.query(models.FtthTipo).filter(models.FtthTipo.id == el.tipo_id).first()
    return feature_from_elemento(el, tipo)


@router.get("/{elem_id}/historial", summary="Historial de auditoría de un elemento")
def historial_elemento(elem_id: int, db: Session = Depends(get_db)):
    """Eventos reales de `auditoria` para este elemento.

    Antes el frontend inventaba un historial cuando esta ruta no existía.
    Ahora devuelve una lista vacía si no hay cambios registrados.
    """
    filtros = [
        (Auditoria.entidad == "elementos") & (Auditoria.entidad_id == str(elem_id)),
        Auditoria.ruta.like(f"%/elementos/{elem_id}%"),
        Auditoria.ruta.like(f"%/contenedores/{elem_id}%"),
    ]
    filas = (
        db.query(Auditoria)
        .filter(or_(*filtros))
        .order_by(Auditoria.creado_en.desc(), Auditoria.id.desc())
        .limit(100)
        .all()
    )
    salida = []
    for fila in filas:
        fecha = fila.creado_en.isoformat() if fila.creado_en else None
        salida.append({
            "id": fila.id,
            "usuario": fila.usuario_nombre or "Sistema",
            "accion": fila.accion,
            "fecha": fecha,
            "cambiado_en": fecha,
            "actualizacion": fila.detalle,
            "detalle": fila.detalle,
            "metodo": fila.metodo,
            "ruta": fila.ruta,
            "estado": fila.estado,
        })
    return salida


@router.get("/{elem_id}/fotos", summary="Fotos del elemento")
def fotos_elemento(elem_id: int):
    """Fase 1: todavía no se almacenan fotos.

    Se devuelve una lista vacía para que la UI muestre el estado real
    ("sin archivos") en vez de inventar contenido.
    """
    return []


@router.put("/{elem_id}")
def actualizar_elemento(elem_id: int, payload: Dict[str, Any], db: Session = Depends(get_db),
                        usuario=Depends(usuario_actual)):
    # Actualización genérica de instancia
    el = elemento_del_tenant(db, elem_id, usuario)

    base_revision = payload.get("base_revision")
    if base_revision is not None and int(base_revision) != int(el.revision or 0):
        raise HTTPException(
            status_code=409,
            detail=(
                f"Conflicto de revisión: el elemento #{el.id} está en revisión "
                f"{int(el.revision or 0)} (se envió {int(base_revision)})."
            ),
        )

    nuevo_propiedades = dict(el.propiedades_instancia or {})

    # Posición ANTERIOR: la necesita el recálculo de los cables que pasan por este
    # poste para saber qué vértices eran suyos (y moverlos a la posición nueva).
    lat_antes, lon_antes = el.lat, el.lon
    coords_antes = [list(c) for c in el.coords_json] if isinstance(el.coords_json, list) else None

    # Regla de l?mite de movimiento: un elemento montado en un poste
    # (`poste_ref_id`) no puede alejarse de ?l m?s de LIMITE_MOVIMIENTO_ANCLADO_M.
    # Para moverlo m?s lejos hay que desanclarlo expl?citamente (`poste_ref_id: null`).
    categoria_actual = (el.categoria or "").strip().lower()
    if (
        categoria_actual not in ("cables", "ducto")
        and "lat" in payload and "lon" in payload
        and payload.get("coords_json") is None
        and "poste_ref_id" not in payload
    ):
        info_anclaje = logica.distancia_a_poste_anclado(
            db, el, float(payload["lon"]), float(payload["lat"])
        )
        if info_anclaje is not None:
            poste_ancla, distancia = info_anclaje
            limite = logica.LIMITE_MOVIMIENTO_ANCLADO_M
            if distancia > limite:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        f"El elemento est? anclado al poste #{poste_ancla.id} y no puede "
                        f"moverse m?s de {limite:g} m de ?l. Desancla el elemento o mueve el poste."
                    ),
                )

    # Actualización de tipo_id (plantilla)
    tipo_cambiado = False
    tipo_obj = None
    tipo_anterior = None
    numero_anterior = (el.propiedades_instancia or {}).get("numero")
    if "tipo_id" in payload and payload["tipo_id"] is not None:
        nuevo_tipo_id = int(payload["tipo_id"])
        if nuevo_tipo_id != el.tipo_id:
            if el.tipo_id:
                tipo_anterior = db.query(models.FtthTipo).filter(models.FtthTipo.id == el.tipo_id).first()
            tipo_obj = db.query(models.FtthTipo).filter(models.FtthTipo.id == nuevo_tipo_id).first()
            if not tipo_obj:
                raise HTTPException(404, f"La plantilla de tipo #{nuevo_tipo_id} no existe.")
            if int(tipo_obj.proyecto_id or 0) != int(el.proyecto_id or 0):
                raise HTTPException(
                    status_code=400,
                    detail="La plantilla seleccionada pertenece a otro proyecto.",
                )
            if not ramas.misma_rama(el.categoria, tipo_obj.categoria):
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"La plantilla '{tipo_obj.nombre_id}' ({tipo_obj.categoria}) no "
                        f"pertenece a la misma rama que el elemento ({el.categoria})."
                    ),
                )
            el.tipo_id = nuevo_tipo_id
            tipo_cambiado = True

    es_lineal = (el.categoria or "").strip().lower() in ("cables", "ducto")

    if "coords_json" in payload and payload["coords_json"] is not None:
        el.coords_json = payload["coords_json"]
        if es_lineal:
            el.lat = None
            el.lon = None
    elif "lat" in payload and "lon" in payload:
        if es_lineal:
            # Un elemento lineal (cable o ducto) JAMÁS debe convertirse en un Point.
            # Si se envía lat/lon para mover la fibra, desplazamos el vértice indicado
            # (o el más cercano) dentro de su LineString manteniendo su trazado completo.
            el.lat = None
            el.lon = None
            nueva_lon = float(payload["lon"])
            nueva_lat = float(payload["lat"])
            coords_actuales = list(el.coords_json) if isinstance(el.coords_json, list) else []
            if len(coords_actuales) >= 2:
                idx_mover = _entero(payload.get("vertice_idx"))
                if idx_mover is None or not (0 <= idx_mover < len(coords_actuales)):
                    ref_lon = float(payload.get("origen_lon", nueva_lon))
                    ref_lat = float(payload.get("origen_lat", nueva_lat))
                    idx_mover = min(
                        range(len(coords_actuales)),
                        key=lambda i: (coords_actuales[i][0] - ref_lon) ** 2 + (coords_actuales[i][1] - ref_lat) ** 2,
                    )
                nuevas_coords = [list(pt) for pt in coords_actuales]
                nuevas_coords[idx_mover] = [nueva_lon, nueva_lat]
                el.coords_json = nuevas_coords
        else:
            el.lat = payload["lat"]
            el.lon = payload["lon"]
    elif es_lineal and (el.lat is not None or el.lon is not None):
        el.lat = None
        el.lon = None
    if "poste_ref_id" in payload:
        el.poste_ref_id = payload["poste_ref_id"]
    if "propiedades_instancia" in payload:
        nuevo_propiedades = estados.aplicar_actualizacion(
            el.categoria, nuevo_propiedades, payload["propiedades_instancia"] or {}
        )
        tags_arr = nuevo_propiedades.get("etiquetas") or ([nuevo_propiedades.get("etiqueta")] if nuevo_propiedades.get("etiqueta") else [])
        if tags_arr:
            colores_map = dict(nuevo_propiedades.get("etiquetas_colores") or {})
            faltantes = [t for t in tags_arr if t not in colores_map]
            if faltantes:
                pid = el.proyecto_id or payload.get("proyecto_id") or 1
                tags_db = db.query(models.FtthEtiqueta).filter(
                    (models.FtthEtiqueta.proyecto_id == pid) | (models.FtthEtiqueta.proyecto_id == 1) | (models.FtthEtiqueta.proyecto_id.is_(None))
                ).all()
                lookup = {e.nombre.strip().lower(): (e.color or "#0284c7") for e in tags_db}
                for t in faltantes:
                    colores_map[t] = lookup.get(t.strip().lower(), "#0284c7")
            nuevo_propiedades["etiquetas_colores"] = colores_map

    # Sincronización de nombre / name
    if "name" in nuevo_propiedades and "nombre" not in nuevo_propiedades:
        nuevo_propiedades["nombre"] = nuevo_propiedades["name"]
    elif "nombre" in nuevo_propiedades and "name" not in nuevo_propiedades:
        nuevo_propiedades["name"] = nuevo_propiedades["nombre"]

    # Normaliza las banderas de estado OZMap (implantado/en proyecto/certificado,
    # usable/licenciamiento de poste, etc.) y conserva alias legados.
    nuevo_propiedades = estados.normalizar_propiedades(el.categoria, nuevo_propiedades)

    # Cambio de PLANTILLA dentro de la misma rama: el elemento sale de la
    # secuencia de su tipo anterior y toma el siguiente número de la nueva
    # plantilla (atómico). Así «Poste 8 m #18» pasa a «Poste 12 m #N».
    if tipo_cambiado and tipo_obj is not None:
        nuevo_numero = logica.siguiente_numero_tipo(db, el.proyecto_id, tipo_obj.id)
        nuevo_propiedades["numero"] = nuevo_numero
        # Si el nombre era el automático de la plantilla anterior, se actualiza
        # al de la nueva plantilla; un nombre personalizado se respeta.
        nombre_actual = str(
            nuevo_propiedades.get("nombre") or nuevo_propiedades.get("name") or ""
        ).strip()
        old_tipo_nombre = getattr(tipo_anterior, "nombre_id", None) or ""
        auto_anteriores = set()
        if numero_anterior is not None:
            if old_tipo_nombre:
                auto_anteriores.add(f"{old_tipo_nombre} #{numero_anterior}".strip())
            auto_anteriores.add(f"{el.categoria} #{numero_anterior}".strip())
        if not nombre_actual or nombre_actual in auto_anteriores:
            nombre_auto = f"{tipo_obj.nombre_id} #{nuevo_numero}"
            nuevo_propiedades["nombre"] = nombre_auto
            nuevo_propiedades["name"] = nombre_auto

    if "extremo_A_id" in payload:
        el.extremo_A_id = payload["extremo_A_id"]
    elif "extremo_A_id" in nuevo_propiedades:
        el.extremo_A_id = nuevo_propiedades["extremo_A_id"]

    if "extremo_B_id" in payload:
        el.extremo_B_id = payload["extremo_B_id"]
    elif "extremo_B_id" in nuevo_propiedades:
        el.extremo_B_id = nuevo_propiedades["extremo_B_id"]

    if "reserva_A_m" in payload:
        el.reserva_A_m = payload["reserva_A_m"]
    if "reserva_B_m" in payload:
        el.reserva_B_m = payload["reserva_B_m"]

    from sqlalchemy.orm.attributes import flag_modified
    el.propiedades_instancia = nuevo_propiedades
    flag_modified(el, "propiedades_instancia")

    if (el.categoria or "").lower() == "cables":
        from app.api import ftth_logica as logica_router
        if not tipo_obj and el.tipo_id:
            tipo_obj = db.query(models.FtthTipo).filter(models.FtthTipo.id == el.tipo_id).first()
        if tipo_obj and tipo_cambiado:
            logica_router.sincronizar_cambio_tipo_cable(db, el, tipo_obj)
        else:
            logica_router.sincronizar_extremos_cable_a_hilos(db, el)

    # ── Sincronización bidireccional de anclajes ─────────────────────────────
    # - Mover un poste/armario: los cables que pasan por él se rehacen y las
    #   cajas/mangas montadas en él lo acompañan (y sus cables también).
    # - Mover una caja/manga: los cables anclados a ella se arrastran hacia su
    #   nueva posición.
    # - Editar la geometría de un cable: las cajas/mangas ancladas quedan sobre
    #   la línea nueva (nunca fuera).
    recalculados: List[Dict[str, Any]] = []
    elementos_recalculados: List[Dict[str, Any]] = []
    categoria_norm = (el.categoria or "").strip().lower()
    es_punto_movido = ("lat" in payload and "lon" in payload) and not es_lineal
    boxes_montadas: List[Dict[str, Any]] = []

    def _agregar_cable(entrada):
        cid = _entero(entrada.get("cable_id"))
        for i, previo in enumerate(recalculados):
            if _entero(previo.get("cable_id")) == cid:
                fusion = dict(entrada)
                puntos = list(previo.get("puntos_anclados") or []) + list(entrada.get("puntos_anclados") or [])
                if puntos:
                    fusion["puntos_anclados"] = puntos
                recalculados[i] = fusion
                return
        recalculados.append(entrada)

    def _agregar_elementos(puntos):
        for p in (puntos or []):
            if not isinstance(p, dict):
                continue
            eid = _entero(p.get("elemento_id", p.get("id")))
            reemplazado = False
            for i, previo in enumerate(elementos_recalculados):
                if _entero(previo.get("elemento_id", previo.get("id"))) == eid:
                    elementos_recalculados[i] = p
                    reemplazado = True
                    break
            if not reemplazado:
                elementos_recalculados.append(p)

    if es_punto_movido:
        db.flush()
        # 0) Regla de anclaje: un hijo movido se reancla al poste bajo su nueva
        #    posici?n o se desancla si se alej? del suyo (as? mover el poste luego
        #    no lo teletransporta de vuelta).
        if "poste_ref_id" not in payload:
            logica.reanclar_punto_movido(db, el)
        db.flush()
        # 1) Las cajas/mangas y reservas montadas en el elemento movido siguen al elemento.
        boxes_montadas = logica.mover_puntos_anclados_al_poste(db, el, lon_antes, lat_antes)
        _agregar_elementos([logica._info_punto_movido(item["elemento"]) for item in boxes_montadas])
        if boxes_montadas:
            db.flush()
        # 2) Si se movió una caja/manga, los cables anclados la siguen.
        if categoria_norm in logica.CATS_CAJA_MANGA:
            for c in logica.actualizar_cables_por_punto_movido(db, el, lon_antes, lat_antes):
                _agregar_elementos(c.get("puntos_anclados"))
                _agregar_cable(c)
        # 3) Los cables anclados a las cajas/mangas que se movieron con el poste
        #    también se actualizan ANTES de recalcular los cables del poste: así la
        #    ruta deja de apuntar al punto libre viejo y pasa a `{"elemento": id}`,
        #    de modo que el recálculo posterior ya no devuelve la caja atrás.
        #    (Las reservas no son anclas de cable: solo acompañan al poste.)
        for item in boxes_montadas:
            box = item["elemento"]
            if not (logica._es_caja_o_manga(box.categoria) or logica._es_armario(box.categoria)):
                continue
            for c in logica.actualizar_cables_por_punto_movido(
                db, box, item["lon_antes"], item["lat_antes"]
            ):
                _agregar_elementos(c.get("puntos_anclados"))
                _agregar_cable(c)
        if boxes_montadas or categoria_norm in logica.CATS_CAJA_MANGA:
            db.flush()

    # ¿Se movió un POSTE o ARMARIO? Entonces los cables que pasan por él o anclan en él
    # se rehacen para que su línea siga al elemento.
    if ("lat" in payload or "lon" in payload) and categoria_norm in ("poste", "postes", "armario"):
        db.flush()
        for c in logica.recalcular_cables_del_poste(db, el, lon_antes, lat_antes):
            _agregar_elementos(c.get("puntos_anclados"))
            _agregar_cable(c)
        # Log de servidor: deja ver que el recálculo está disparando y a qué cables
        print(f"[geometria] {el.categoria} #{nuevo_propiedades.get('numero')} (id {el.id}) movido "
              f"({lon_antes},{lat_antes}) -> ({el.lon},{el.lat}) · "
              f"cables recalculados={[c['cable_id'] for c in recalculados]}", flush=True)
        for c in recalculados:
            print(f"[geometria]    cable {c['cable_id']}: {c['vertices']} vertices "
                  f"({c['vertices_movidos']} movidos, modo {c['modo']}) · "
                  f"postes_intermedios={c['postes_intermedios']}", flush=True)

    if es_lineal and isinstance(el.coords_json, list) and len(el.coords_json) >= 2:
        nuevas_norm = logica._coords_normalizadas(el.coords_json)
        vertices_movidos = []
        if coords_antes and len(coords_antes) == len(nuevas_norm):
            for viejo, nuevo in zip(logica._coords_normalizadas(coords_antes), nuevas_norm):
                if abs(viejo[0] - nuevo[0]) > 1e-10 or abs(viejo[1] - nuevo[1]) > 1e-10:
                    vertices_movidos.append([viejo, nuevo])
        puntos_anclados = []
        if categoria_norm == "cables":
            puntos_anclados = logica.sincronizar_puntos_anclados_al_cable(
                db, el, coords_anteriores=coords_antes, vertices_movidos=vertices_movidos
            )
            _agregar_elementos(puntos_anclados)
        _agregar_cable({
            "cable_id": el.id,
            "coords": el.coords_json,
            "vertices": len(el.coords_json),
            "vertices_movidos": 1,
            "modo": "vertice_cable",
            "postes_intermedios": nuevo_propiedades.get("postes_intermedios") or [],
            "puntos_anclados": puntos_anclados,
        })

    encolar_evento(db, tenant_de(usuario), "elemento.actualizado", {
        "id": el.id,
        "proyecto_id": el.proyecto_id,
        "categoria": el.categoria,
    })
    el.revision = int(el.revision or 0) + 1
    db.commit()
    db.refresh(el)
    tipo_respuesta = tipo_obj or (
        db.query(models.FtthTipo).filter(models.FtthTipo.id == el.tipo_id).first()
        if el.tipo_id else None
    )
    return {
        "status": "ok",
        "revision": int(getattr(el, "revision", 0) or 0),
        "cables_recalculados": recalculados,
        "elementos_recalculados": elementos_recalculados,
        "coords": el.coords_json if es_lineal else None,
        "tipo_id": el.tipo_id,
        "numero": (el.propiedades_instancia or {}).get("numero"),
        "feature": feature_from_elemento(el, tipo_respuesta),
    }

@router.delete("/{elem_id}")
def eliminar_elemento(elem_id: int, db: Session = Depends(get_db),
                      usuario=Depends(usuario_actual)):
    el = elemento_del_tenant(db, elem_id, usuario)
    # Los hijos (tubos, hilos, extremos, puertos, bandejas...) se borran AQUÍ:
    # en SQLite los `ON DELETE CASCADE` de los modelos no se aplican solos, y sus
    # huérfanos los heredaba un elemento NUEVO al reutilizarse el id.
    hijos = logica.borrar_hijos_del_elemento(db, elem_id)
    encolar_evento(db, tenant_de(usuario), "elemento.eliminado", {
        "id": el.id,
        "proyecto_id": el.proyecto_id,
        "categoria": el.categoria,
    })
    db.delete(el)
    db.commit()
    print(f"[limpieza] elemento #{elem_id} borrado · filas hijas eliminadas={hijos}", flush=True)
    return {"status": "eliminado"}

def feature_from_elemento(el: models.FtthElemento, tipo: models.FtthTipo = None) -> dict:
    # GeoJSON estándar: cables y ductos siempre conservan su geometría LineString
    es_lineal = (el.categoria or "").strip().lower() in ("cables", "ducto")
    geom = None
    if es_lineal and el.coords_json is not None:
        geom = {"type": "LineString", "coordinates": el.coords_json}
    elif el.lat is not None and el.lon is not None:
        geom = {"type": "Point", "coordinates": [el.lon, el.lat]}
    elif el.coords_json is not None:
        geom = {"type": "LineString", "coordinates": el.coords_json}

    # El tipo (plantilla) puede haber sido eliminado: se usan valores por defecto
    # en vez de reventar con AttributeError.
    inst = el.propiedades_instancia or {}
    tipo_props = getattr(tipo, "propiedades", None) or {}
    vista_estado = estados.leer_estado(el.categoria, inst)

    color_inst = inst.get("color")
    color_final = estados.color_para_estado(
        el.categoria,
        vista_estado,
        tipo_props,
        color_tipo=getattr(tipo, "color_mapa", None),
        color_personalizado=color_inst if isinstance(color_inst, str) and color_inst.strip() else None,
    )

    # Trazado rayado / discontinuo (a criterio del usuario para troncales o proyectos)
    rayado_raw = inst.get("rayado")
    if rayado_raw is not None:
        if isinstance(rayado_raw, str):
            rayado = rayado_raw.lower() in ("true", "1", "yes", "si", "rayado")
        else:
            rayado = bool(rayado_raw)
    else:
        rayado = str(inst.get("estilo_linea", "")).lower() == "rayado" 

    tags_list = inst.get("etiquetas") or ([inst.get("etiqueta")] if inst.get("etiqueta") else [])
    tag_str = inst.get("etiqueta") or (tags_list[0] if tags_list else "")
    tag_colores = inst.get("etiquetas_colores") or {}

    props = {
        "id": el.id,
        "proyecto_id": el.proyecto_id,
        "categoria": el.categoria,
        "tipo_id": el.tipo_id,
        "revision": int(getattr(el, "revision", 0) or 0),
        "tipo_nombre": getattr(tipo, "nombre_id", None) or "Sin plantilla",
        "color": color_final,
        "estado_color": color_final,
        "implantado": bool(vista_estado["implantado"]),
        **estados.campos_feature(el.categoria, inst),
        "grosor": estados.grosor_para_estado(el.categoria, vista_estado, tipo_props),
        "rayado": rayado,
        "lat": None if es_lineal else el.lat,
        "lon": None if es_lineal else el.lon,
        "foto": getattr(tipo, "foto", None),
        "observaciones": getattr(tipo, "observaciones", None),
        "poste_ref_id": el.poste_ref_id,
        "extremo_A_id": el.extremo_A_id if el.extremo_A_id is not None else inst.get("extremo_A_id"),
        "extremo_B_id": el.extremo_B_id if el.extremo_B_id is not None else inst.get("extremo_B_id"),
        "numero": inst.get("numero"),
        "etiquetas": tags_list,
        "etiqueta": tag_str,
        "etiquetas_colores": tag_colores,
        "propiedades_tipo": tipo_props,
        "propiedades_instancia": inst,
        "sin_plantilla": tipo is None,
    }
    
    return {
        "type": "Feature",
        "id": el.id,
        "geometry": geom,
        "properties": props
    }
