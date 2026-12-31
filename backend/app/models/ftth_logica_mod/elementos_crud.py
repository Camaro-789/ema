"""Alta unificada de elementos y borrado en cascada de la capa lógica."""
from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    ForeignKey,
    UniqueConstraint,
    Index,
    JSON,
    Text,
    DateTime,
    cast,
)
from sqlalchemy import func
from sqlalchemy import update
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
import math
import re

from app.database import Base


from app.models.ftth_logica_mod.normalizacion import _to_int, normalizar_cable
from app.models.ftth_logica_mod.secuencias import (
    siguiente_numero,
    siguiente_numero_tipo,
)
from app.models.ftth_logica_mod.geometria_reactiva import (
    geometria_desde_trazado,
    poste_mas_cercano,
    postes_de_la_geometria,
    sincronizar_puntos_anclados_al_cable,
)

# ── Alta de un elemento (misma lógica que el POST /api/elementos/) ────────────


def crear_elemento_en_db(
    db,
    *,
    proyecto_id,
    tipo_id,
    categoria,
    lat=None,
    lon=None,
    coords_json=None,
    poste_ref_id=None,
    propiedades_instancia=None,
    commit=True,
):
    """
    Crea un elemento con LA MISMA lógica que el endpoint `POST /api/elementos/`:
    número visible correlativo, geometría armada desde la ruta (postes EN VIVO),
    `postes_intermedios` deducidos de la geometría si faltan y —si es un cable—
    materialización de sus hilos con los extremos A y B ya anclados.

    Existe para que la DIVISIÓN de un cable cree sus dos cables por este mismo
    camino y no por una copia que se desincronice con el endpoint.

    Devuelve el `FtthElemento` creado. Con `commit=False` NO confirma la
    transacción (lo hace quien llama), para poder crear varias filas de golpe.
    """
    import app.models.ftth_models as fisicos

    instancia = dict(propiedades_instancia or {})
    if not _to_int(instancia.get("numero")):
        tipo_id_int = _to_int(tipo_id)
        if tipo_id_int:
            instancia["numero"] = siguiente_numero_tipo(db, proyecto_id, tipo_id_int)
        else:
            instancia["numero"] = siguiente_numero(db, proyecto_id, categoria)

    # Si el trazado pasó por postes, la geometría se arma con su posición ACTUAL
    # (así la línea sigue al poste cuando se mueve). Un trazado libre se deja igual.
    coords = coords_json
    calculadas = geometria_desde_trazado(db, instancia, coords)
    if calculadas and len(calculadas) >= 2:
        coords = calculadas

    # Si el trazado no anotó los postes, se DEDUCEN de la geometría (≤2 m).
    if not instancia.get("postes_intermedios"):
        deducidos = postes_de_la_geometria(db, proyecto_id, coords)
        if deducidos:
            instancia["postes_intermedios"] = deducidos

    # Una CAJA (o cualquier punto que cuelga de un poste) colocada CERCA de un poste
    # se ANCLA a él automáticamente, aunque el clic no viniera del menú «Agregar … a
    # este poste». Sin esto, «meter el cable al diagrama» no ofrecía nada: la
    # detección (`cables_divisibles`) depende de `poste_ref_id`.
    poste_ref_id = _to_int(poste_ref_id)
    if not poste_ref_id and lat is not None and lon is not None \
            and (categoria or "").lower() not in ("poste", "postes", "ducto", "ductos", "cables"):
        poste_ref_id = poste_mas_cercano(db, proyecto_id, lon, lat)

    # Si un cable nace o termina en un nodo terminal (armario, ODF, OLT) en su ruta
    # y el cliente dejó extremo_A_id / extremo_B_id vacío, se auto-ancla ese extremo.
    if (categoria or "").lower() == "cables":
        ids_ruta = instancia.get("postes_intermedios") or []
        if isinstance(ids_ruta, list) and ids_ruta:
            if not _to_int(instancia.get("extremo_A_id")):
                primero_id = _to_int(ids_ruta[0])
                if primero_id:
                    el_ini = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == primero_id).first()
                    if el_ini and (el_ini.categoria or "").lower() in ("armario", "odf", "olt"):
                        instancia["extremo_A_id"] = primero_id
            if not _to_int(instancia.get("extremo_B_id")) and len(ids_ruta) >= 2:
                ultimo_id = _to_int(ids_ruta[-1])
                if ultimo_id and ultimo_id != _to_int(instancia.get("extremo_A_id")):
                    el_fin = db.query(fisicos.FtthElemento).filter(fisicos.FtthElemento.id == ultimo_id).first()
                    if el_fin and (el_fin.categoria or "").lower() in ("armario", "odf", "olt"):
                        instancia["extremo_B_id"] = ultimo_id

    nuevo = fisicos.FtthElemento(
        proyecto_id=proyecto_id,
        tipo_id=tipo_id,
        categoria=categoria,
        lat=lat,
        lon=lon,
        coords_json=coords,
        poste_ref_id=poste_ref_id,
        extremo_A_id=instancia.get("extremo_A_id"),
        extremo_B_id=instancia.get("extremo_B_id"),
        reserva_A_m=instancia.get("reserva_A_m", 0),
        reserva_B_m=instancia.get("reserva_B_m", 0),
        propiedades_instancia=instancia,
    )
    db.add(nuevo)
    db.flush()          # deja el id disponible para materializar sus hilos

    if (categoria or "").lower() == "cables":
        from app.api import ftth_logica as logica_router
        logica_router.auto_materializar_cable(nuevo, db, commit=False)

    if (categoria or "").lower() == "cajanap" and tipo_id:
        tipo_caja = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == tipo_id).first()
        if tipo_caja and tipo_caja.propiedades:
            sp_val = tipo_caja.propiedades.get("splitter_interno")
            if sp_val and str(sp_val).strip().lower() not in ("sin splitter", "sin_splitter", "none", "", "false", "0"):
                sp_tipo = None
                if str(sp_val).isdigit():
                    sp_tipo = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == int(sp_val)).first()
                if not sp_tipo:
                    sp_tipo = db.query(fisicos.FtthTipo).filter(
                        fisicos.FtthTipo.proyecto_id == proyecto_id,
                        fisicos.FtthTipo.categoria == "splitter",
                        fisicos.FtthTipo.nombre_id == str(sp_val).strip()
                    ).first()
                if sp_tipo or str(sp_val).strip():
                    from app.api import ftth_logica as logica_router
                    division_calc = (sp_tipo.propiedades.get("division") or sp_tipo.propiedades.get("relacion_division") or str(sp_val)) if sp_tipo else str(sp_val)
                    payload_sp = logica_router.DispositivoCreate(
                        tipo="splitter",
                        tipo_id=sp_tipo.id if sp_tipo else None,
                        division=division_calc,
                    )
                    try:
                        logica_router.crear_dispositivo(nuevo.id, payload_sp, db)
                        print(f"[cajanap] Splitter interno auto-materializado en caja #{nuevo.id} (tipo {sp_tipo.id if sp_tipo else division_calc})", flush=True)
                    except Exception as e:
                        print(f"[cajanap] Advertencia creando splitter interno: {e}", flush=True)

    print(f"[linea] {categoria} #{instancia.get('numero')} (id {nuevo.id}) guardado: "
          f"vertices={len(coords or [])} "
          f"postes_intermedios={instancia.get('postes_intermedios')} "
          f"trazado_ruta={'si' if instancia.get('trazado_ruta') else 'no'}", flush=True)

    if commit:
        db.commit()
        db.refresh(nuevo)
    return nuevo


# ── Limpieza de hijos al borrar un elemento o un proyecto ─────────────────────
# SQLite NO aplica los `ON DELETE CASCADE` que declaran los modelos si no se
# activa `PRAGMA foreign_keys=ON` (este proyecto no lo activa). Al borrar un
# elemento sus tubos/hilos/extremos/puertos quedaban HUÉRFANOS y, como los ids se
# reutilizan (SQLite asigna `max(id)+1`), un elemento NUEVO heredaba los del
# borrado: un cable drop aparecía con capacidad 12 y 12 hilos de un cable viejo
# (fue lo que hizo fallar `prueba_cable_estructura.py`). Se limpian explícitamente.

# Filas que cuelgan de un ELEMENTO (se borran antes que él).
_HIJOS_POR_ELEMENTO = (
    # Los empalmes van PRIMERO: referencian hilos (de este u otro cable) y bandejas,
    # así que deben desaparecer antes de borrar esos hilos/bandejas.
    ("ftth_empalmes", "nodo_id = :k"),
    ("ftth_empalmes",
     "fibra_a_id IN (SELECT id FROM ftth_cable_fibras WHERE elemento_id = :k)"),
    ("ftth_empalmes",
     "fibra_b_id IN (SELECT id FROM ftth_cable_fibras WHERE elemento_id = :k)"),
    ("ftth_fibra_extremos",
     "fibra_id IN (SELECT id FROM ftth_cable_fibras WHERE elemento_id = :k)"),
    ("ftth_cable_fibras", "elemento_id = :k"),
    ("ftth_puertos", "elemento_id = :k"),
    ("ftth_dispositivos", "elemento_id = :k"),
    ("ftth_bandejas", "elemento_id = :k"),
    ("ftth_diagrama_posiciones", "elemento_id = :k"),
    ("ftth_olt_onus", "elemento_id = :k"),
    ("ftth_olt_alarmas", "elemento_id = :k"),
    ("ftth_carpeta_elementos", "elemento_id = :k"),
    ("carpeta_elementos", "elemento_id = :k"),
    ("ftth_cable_tubos", "elemento_id = :k"),
)

# Tablas con `proyecto_id` que se borran al borrar un proyecto.
_HIJOS_POR_PROYECTO = (
    "ftth_empalmes",
    "ftth_fibra_extremos",
    "ftth_cable_fibras",
    "ftth_cable_tubos",
    "ftth_puertos",
    "ftth_dispositivos",
    "ftth_bandejas",
    "ftth_diagrama_posiciones",
    "ftth_carpetas",
    "ftth_secuencias",
)

# Tablas de enlace sin `proyecto_id`: se borran por el elemento.
_ENLACES_POR_ELEMENTO = ("ftth_carpeta_elementos", "carpeta_elementos")

# Columnas FK nullable que deben quedar en NULL al borrar un elemento (conservar historial/cables).
_NULL_COLS_POR_ELEMENTO = (
    # Un poste borrado no debe dejar referencias colgando.
    ("ftth_elementos", "poste_ref_id"),
    ("ftth_fibra_extremos", "nodo_id"),
    # Un CABLE apunta a sus dos nodos por estas columnas. Si el nodo desaparece y
    # no se limpian, el cable queda apuntando a un id inexistente y DESAPARECE de
    # todos los diagramas (la consulta es `extremo_A_id == nodo`), además de dejar
    # sus hilos sin nodo.
    ("ftth_elementos", "extremo_A_id"),
    ("ftth_elementos", "extremo_B_id"),
    ("ftth_eventos_otdr", "cable_id"),
    ("ftth_eventos_otdr", "poste_prev_id"),
    ("ftth_eventos_otdr", "poste_next_id"),
)


def _ejecutar(db, sql, **params):
    """Sentencia SQL guardada: si la tabla/columna no existe, avisa y sigue (no rompe)."""
    try:
        db.execute(text(sql), params)
        return True
    except Exception as e:  # pragma: no cover - defensivo
        print(f"[limpieza] aviso al ejecutar {sql[:60]}...: {e}", flush=True)
        return False


def _liberar_cliente_puertos(db, condicion, **params):
    """Pone a NULL elemento_id/puerto_id y libera asignaciones activas o reservadas conservando historial."""
    return _ejecutar(
        db,
        f"UPDATE ftth_cliente_puertos "
        f"SET elemento_id = NULL, "
        f"    puerto_id = NULL, "
        f"    fecha_liberacion = CASE "
        f"        WHEN estado IN ('activa', 'reservada') AND fecha_liberacion IS NULL "
        f"        THEN CURRENT_TIMESTAMP ELSE fecha_liberacion END, "
        f"    estado = CASE WHEN estado IN ('activa', 'reservada') THEN 'liberada' ELSE estado END "
        f"WHERE {condicion}",
        **params,
    )


def liberar_referencias_del_puerto(db, puerto_id):
    """Desvincula y libera filas de ftth_cliente_puertos que apunten al puerto eliminado."""
    return _liberar_cliente_puertos(db, "puerto_id = :p", p=int(puerto_id))


def borrar_hijos_del_elemento(db, elemento_id):
    """Borra las filas que cuelgan de un elemento (tubos, hilos, extremos, puertos...) y limpia FKs."""
    k = int(elemento_id)
    # Conservar historial de asignaciones de clientes antes de eliminar ftth_puertos.
    _liberar_cliente_puertos(
        db,
        "elemento_id = :k OR puerto_id IN (SELECT id FROM ftth_puertos WHERE elemento_id = :k)",
        k=k,
    )

    n = 0
    for tabla, condicion in _HIJOS_POR_ELEMENTO:
        try:
            filas = db.execute(
                text(f"DELETE FROM {tabla} WHERE {condicion}"), {"k": k}
            ).rowcount or 0
            n += filas
        except Exception as e:  # pragma: no cover - defensivo
            print(f"[limpieza] no se pudo limpiar {tabla}: {e}", flush=True)

    for tabla, columna in _NULL_COLS_POR_ELEMENTO:
        _ejecutar(db, f"UPDATE {tabla} SET {columna} = NULL WHERE {columna} = :k", k=k)
    return n


def borrar_datos_del_proyecto(db, proyecto_id):
    """Borra todo el contenido FTTH de un proyecto (elementos, tipos y carpetas incluidos).

    Sin esto, `DELETE /api/projects/{id}` borraba solo la fila del proyecto y dejaba
    sus elementos y todo su contenido (los `ondelete=CASCADE` declarados no se aplican
    en SQLite sin `PRAGMA foreign_keys=ON`).
    """
    k = int(proyecto_id)
    _liberar_cliente_puertos(
        db,
        "elemento_id IN (SELECT id FROM ftth_elementos WHERE proyecto_id = :k) "
        "OR puerto_id IN (SELECT id FROM ftth_puertos WHERE proyecto_id = :k)",
        k=k,
    )
    for tabla, columna in (
        ("ftth_eventos_otdr", "cable_id"),
        ("ftth_eventos_otdr", "poste_prev_id"),
        ("ftth_eventos_otdr", "poste_next_id"),
    ):
        _ejecutar(
            db,
            f"UPDATE {tabla} SET {columna} = NULL "
            f"WHERE {columna} IN (SELECT id FROM ftth_elementos WHERE proyecto_id = :k)",
            k=k,
        )
    for tabla in _HIJOS_POR_PROYECTO:
        _ejecutar(db, f"DELETE FROM {tabla} WHERE proyecto_id = :k", k=k)
    for tabla in _ENLACES_POR_ELEMENTO:
        _ejecutar(db, f"DELETE FROM {tabla} WHERE elemento_id IN "
                      f"(SELECT id FROM ftth_elementos WHERE proyecto_id = :k)", k=k)
    for tabla in ("ftth_elementos", "ftth_tipos"):
        _ejecutar(db, f"DELETE FROM {tabla} WHERE proyecto_id = :k", k=k)

