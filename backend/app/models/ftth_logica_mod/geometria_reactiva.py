"""Geometría reactiva: postes, trazados, anclajes de cajas y cables."""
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


from app.models.ftth_logica_mod.normalizacion import _to_int

# ── Geometría del cable derivada de los postes ────────────────────────────────
# La geometría de un cable vive en `ftth_elementos.coords_json` (columna JSON; en
# esta instalación NO hay PostGIS) y el GeoJSON se arma al leer, así que se puede
# RECALCULAR sin migrar nada. Regla: si el cable pasa por postes, los vértices de
# esos postes se leen SIEMPRE de su lat/lon actual — la línea sigue al poste
# cuando se mueve. Un trazado libre (sin postes) no se toca.

def _coord_guardada(par):
    """[lon, lat] desde una coordenada guardada (lista/tupla), o None si no sirve."""
    if not isinstance(par, (list, tuple)) or len(par) < 2:
        return None
    try:
        return [float(par[0]), float(par[1])]
    except (TypeError, ValueError):
        return None


def _coord_de_elemento(elemento):
    """[lon, lat] ACTUAL de un elemento puntual, o None si no tiene coordenadas."""
    if elemento is None or elemento.lon is None or elemento.lat is None:
        return None
    return _coord_guardada([elemento.lon, elemento.lat])


def _postes_por_id(db, ids):
    """{id: elemento} de los postes indicados (los que existan)."""
    import app.models.ftth_models as fisicos

    limpios = [_to_int(i) for i in (ids or [])]
    limpios = [i for i in limpios if i]
    if not limpios:
        return {}
    filas = (
        db.query(fisicos.FtthElemento)
        .filter(fisicos.FtthElemento.id.in_(limpios))
        .all()
    )
    return {f.id: f for f in filas}


def geometria_desde_trazado(db, props, coords_actuales=None):
    """
    Coordenadas del cable leyendo los postes EN VIVO (o [] si no hay con qué).

    `props["trazado_ruta"]` es la ruta tal como la dibujó el usuario:

        [{"poste": 126}, {"punto": [-72.22, 7.76]}, {"poste": 127}, ...]

    Cada paso de poste se resuelve con su lat/lon ACTUAL; los pasos libres usan su
    punto guardado (así un clic fuera de poste no se pierde). Si el poste ya no
    existe, ese vértice se omite en vez de dejar la línea clavada.

    Sin `trazado_ruta` (cables anteriores) se usa `postes_intermedios` entre el
    primer y el último vértice de la geometría guardada.
    """
    p = props or {}
    ruta = p.get("trazado_ruta")

    if isinstance(ruta, list) and ruta:
        def _id_paso(paso):
            if not isinstance(paso, dict):
                return None
            if paso.get("poste") is not None:
                return paso.get("poste")
            if paso.get("elemento") is not None:
                return paso.get("elemento")
            return None

        ids = [_id_paso(paso) for paso in ruta]
        postes = _postes_por_id(db, ids)
        coords = []
        for paso in ruta:
            if not isinstance(paso, dict):
                continue
            id_paso = _id_paso(paso)
            if id_paso is not None:
                # El paso puede apuntar a un poste, armario o una caja/manga
                # anclada al cable (clave "elemento"): se lee su posición VIVA.
                coord = _coord_de_elemento(postes.get(_to_int(id_paso)))
            else:
                coord = _coord_guardada(paso.get("punto"))
            if coord and coord not in coords[-1:]:
                coords.append(coord)
        return coords

    ids = p.get("postes_intermedios")
    if not isinstance(ids, list) or not ids:
        return []

    postes = _postes_por_id(db, ids)
    guardadas = [_coord_guardada(c) for c in (coords_actuales or [])]
    guardadas = [c for c in guardadas if c]

    coords = []
    if guardadas:
        coords.append(guardadas[0])      # punta de origen del trazado
    for bruto in ids:
        coord = _coord_de_elemento(postes.get(_to_int(bruto)))
        if coord and coord not in coords[-1:]:
            coords.append(coord)
    if len(guardadas) >= 2 and guardadas[-1] not in coords[-1:]:
        coords.append(guardadas[-1])     # punta de destino del trazado
    return coords


# Un vértice a menos de 2 m del poste ES ese poste: los trazados reales dejan el
# racimo de vértices a 0,0-1,2 m del poste y el siguiente punto a más de 13 m, así
# que hay margen de sobra para no confundir un poste con un simple punto de paso.
TOLERANCIA_POSTE_M = 2.0


def _metros_entre(lon1, lat1, lon2, lat2):
    """Distancia en metros entre dos coordenadas (Haversine, suficiente a esta escala)."""
    radio = 6371000.0
    rad = math.pi / 180.0
    dlat = (lat2 - lat1) * rad
    dlon = (lon2 - lon1) * rad
    a = (math.sin(dlat / 2) ** 2
         + math.cos(lat1 * rad) * math.cos(lat2 * rad) * math.sin(dlon / 2) ** 2)
    return radio * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def poste_mas_cercano(db, proyecto_id, lon, lat, tol=TOLERANCIA_POSTE_M):
    """
    Id del POSTE más cercano a (lon, lat) dentro de `tol` metros (o None).

    Permite anclar una caja/manga/… al poste sobre el que se colocó aunque el clic
    NO viniera del menú «Agregar … a este poste»: la detección de cables que pasan
    por ahí (`cables_divisibles`) depende de `poste_ref_id`, así que sin esto una
    caja colocada a mano junto a un poste no ofrecía «meter el cable al diagrama».
    """
    import app.models.ftth_models as fisicos

    if lon is None or lat is None:
        return None
    margen = 0.001  # ~110 m: filtro previo por caja (igual que postes_de_la_geometria)
    postes = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == proyecto_id,
            fisicos.FtthElemento.categoria.in_(["poste", "postes"]),
            fisicos.FtthElemento.lat.between(lat - margen, lat + margen),
            fisicos.FtthElemento.lon.between(lon - margen, lon + margen),
        )
        .all()
    )
    mejor, mejor_d = None, None
    for p in postes:
        if p.lat is None or p.lon is None:
            continue
        d = _metros_entre(lon, lat, p.lon, p.lat)
        if d <= tol and (mejor_d is None or d < mejor_d):
            mejor, mejor_d = p.id, d
    return mejor


def _coords_normalizadas(coords):
    """Lista de [lon, lat] válidos (ignora basura) para poder recorrer la geometría."""
    salida = []
    for c in (coords or []):
        par = _coord_guardada(c)
        if par:
            salida.append(par)
    return salida


def postes_de_la_geometria(db, proyecto_id, coords, tol=TOLERANCIA_POSTE_M):
    """
    Postes por los que PASA esa geometría, EN ORDEN de recorrido.

    Se mira cada vértice y se queda el poste más cercano dentro de la tolerancia
    (2 m), sin repetir consecutivos. Es lo que permite deducir `postes_intermedios`
    de los cables trazados antes de que existiera la lista — sin inventar nada y
    sin que el usuario tenga que retrazar.
    """
    import app.models.ftth_models as fisicos

    puntos = _coords_normalizadas(coords)
    if len(puntos) < 2:
        return []

    lons = [p[0] for p in puntos]
    lats = [p[1] for p in puntos]
    margen = 0.001   # ~110 m de margen para el filtro por caja
    postes = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == proyecto_id,
            fisicos.FtthElemento.categoria.in_(["poste", "postes"]),
            fisicos.FtthElemento.lat.between(min(lats) - margen, max(lats) + margen),
            fisicos.FtthElemento.lon.between(min(lons) - margen, max(lons) + margen),
        )
        .all()
    )
    if not postes:
        return []

    ruta = []
    for p in puntos:
        mejor, mejor_d = None, None
        for poste in postes:
            if poste.lat is None or poste.lon is None:
                continue
            d = _metros_entre(p[0], p[1], poste.lon, poste.lat)
            if d <= tol and (mejor_d is None or d < mejor_d):
                mejor, mejor_d = poste.id, d
        if mejor is not None and (not ruta or ruta[-1] != mejor):
            ruta.append(mejor)
    return ruta


def mover_vertices_del_poste(coords, lon_antes, lat_antes, lon_nuevo, lat_nuevo,
                             tol=TOLERANCIA_POSTE_M):
    """
    Mueve a la posición nueva TODOS los vértices que estaban en la posición vieja.

    Devuelve (coordenadas_nuevas, cuántos vértices movió). No cambia el número de
    vértices ni el resto de la forma: solo despega el racimo del poste de su
    coordenada anterior (que es lo que dejaba la línea "clavada").
    """
    if lon_antes is None or lat_antes is None or lon_nuevo is None or lat_nuevo is None:
        return None, 0
    nuevas, movidos = [], 0
    for c in _coords_normalizadas(coords):
        if _metros_entre(c[0], c[1], lon_antes, lat_antes) <= tol:
            nuevas.append([lon_nuevo, lat_nuevo])
            movidos += 1
        else:
            nuevas.append(c)
    return (nuevas, movidos) if movidos else (None, 0)


# ── Sincronización bidireccional cable ↔ cajas/mangas ancladas ───────────────
# Una caja/manga está ANCLADA a un cable cuando:
#   a) es su extremo lógico A o B (`extremo_A_id` / `extremo_B_id`), o
#   b) cuelga de un poste/nodo que el cable recorre (`poste_ref_id` dentro de la
#      ruta: `postes_intermedios` / `trazado_ruta` / geometría), o
#   c) estaba sobre la geometría anterior del cable (trazado libre sin poste).
# En los tres casos su posición debe quedar SIEMPRE sobre la línea del cable, y
# al moverla debe arrastrar la geometría del cable hacia su nueva posición.
CATS_CAJA_MANGA = (
    "cajanap", "caja", "cajas", "nap", "caja-nap", "caja_nap", "cto",
    "manga", "mangas",
)
CATS_RESERVA_POSTE = ("reserva", "reservas")
CATS_ARMARIO = ("armario", "armarios")
CATS_ANCLABLES_POSTE = CATS_CAJA_MANGA + CATS_RESERVA_POSTE + CATS_ARMARIO
TOLERANCIA_ANCLAJE_M = 2.5
# Un elemento montado en un poste no puede moverse m?s all? de este radio
# desde su poste: para moverlo m?s lejos debe desanclarse expl?citamente.
LIMITE_MOVIMIENTO_ANCLADO_M = TOLERANCIA_ANCLAJE_M


def _es_caja_o_manga(categoria):
    return str(categoria or "").strip().lower() in CATS_CAJA_MANGA


def _es_armario(categoria):
    return str(categoria or "").strip().lower() in CATS_ARMARIO


def _es_anclable_al_poste(categoria):
    return str(categoria or "").strip().lower() in CATS_ANCLABLES_POSTE


def _punto_proyectado_en_segmento(p, a, b):
    """Punto [lon, lat] más cercano a `p` dentro del segmento a→b (proyección local)."""
    lat0 = ((a[1] + b[1]) / 2.0) * math.pi / 180.0
    kx = math.cos(lat0) or 1.0
    ax, ay = a[0] * kx, a[1]
    bx, by = b[0] * kx, b[1]
    px, py = p[0] * kx, p[1]
    dx, dy = bx - ax, by - ay
    denom = dx * dx + dy * dy
    if denom <= 0:
        t = 0.0
    else:
        t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / denom))
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]


def _punto_mas_cercano_en_linea(coords, lon, lat):
    """(distancia_m, [lon, lat]) del punto de la polilínea más cercano a (lon, lat)."""
    puntos = _coords_normalizadas(coords)
    if not puntos:
        return None, None
    if len(puntos) == 1:
        return _metros_entre(lon, lat, puntos[0][0], puntos[0][1]), puntos[0]
    mejor_pt, mejor_d = None, None
    for i in range(len(puntos) - 1):
        cand = _punto_proyectado_en_segmento([lon, lat], puntos[i], puntos[i + 1])
        d = _metros_entre(lon, lat, cand[0], cand[1])
        if mejor_d is None or d < mejor_d:
            mejor_d, mejor_pt = d, cand
    return mejor_d, mejor_pt


def _ids_nodos_de_cable(db, cable):
    """Ids de todos los nodos que el cable usa como ruta (postes, armarios, cajas…)."""
    props = dict(cable.propiedades_instancia or {})
    ids = []

    def _add(valor):
        i = _to_int(valor)
        if i and i not in ids:
            ids.append(i)

    for bruto in (props.get("postes_intermedios") or []):
        _add(bruto)
    ruta = props.get("trazado_ruta")
    if isinstance(ruta, list):
        for paso in ruta:
            if not isinstance(paso, dict):
                continue
            if paso.get("poste") is not None:
                _add(paso.get("poste"))
            if paso.get("elemento") is not None:
                _add(paso.get("elemento"))
    _add(cable.extremo_A_id)
    _add(cable.extremo_B_id)
    for pid in postes_de_la_geometria(db, cable.proyecto_id, cable.coords_json):
        _add(pid)
    return ids


def _cajas_mangas_del_proyecto(db, proyecto_id):
    import app.models.ftth_models as fisicos

    filas = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == proyecto_id,
            fisicos.FtthElemento.lat.isnot(None),
            fisicos.FtthElemento.lon.isnot(None),
        )
        .all()
    )
    return [f for f in filas if _es_caja_o_manga(f.categoria)]


def _info_punto_movido(el):
    return {
        "elemento_id": el.id,
        "id": el.id,
        "categoria": el.categoria,
        "lat": el.lat,
        "lon": el.lon,
        "poste_ref_id": el.poste_ref_id,
    }


def sincronizar_puntos_anclados_al_cable(
    db,
    cable,
    coords_anteriores=None,
    vertices_movidos=None,
    tol=None,
):
    """
    Recoloca las cajas/mangas ancladas al cable sobre su geometría ACTUAL.

    - Un extremo lógico A/B se pega a la punta correspondiente del cable.
    - Una caja/manga montada en un nodo de la ruta (o que estaba sobre la línea
      anterior) se proyecta al punto más cercano de la línea nueva.
    - Si se movió un vértice concreto (edición directa del cable), lo que estaba
      en ese vértice sigue al vértice nuevo en vez de buscar otro tramo.

    Devuelve la lista de cajas/mangas cuya lat/lon cambió.
    """
    import app.models.ftth_models as fisicos

    if tol is None:
        tol = TOLERANCIA_ANCLAJE_M
    coords = _coords_normalizadas(cable.coords_json)
    if len(coords) < 2:
        return []

    ids_ruta = set(_ids_nodos_de_cable(db, cable))
    ext_a = _to_int(cable.extremo_A_id)
    ext_b = _to_int(cable.extremo_B_id)
    movidos = []
    cambios_vertices = []
    for par in (vertices_movidos or []):
        if isinstance(par, (list, tuple)) and len(par) == 2:
            viejo = _coord_guardada(par[0])
            nuevo = _coord_guardada(par[1])
            if viejo and nuevo:
                cambios_vertices.append((viejo, nuevo))

    for box in _cajas_mangas_del_proyecto(db, cable.proyecto_id):
        if box.id == cable.id or box.lon is None or box.lat is None:
            continue
        ancla = None
        if ext_a == box.id:
            ancla = "A"
        elif ext_b == box.id:
            ancla = "B"
        elif _to_int(box.poste_ref_id) and _to_int(box.poste_ref_id) in ids_ruta:
            ancla = "ruta"
        elif coords_anteriores is not None:
            d_old, _ = _punto_mas_cercano_en_linea(coords_anteriores, box.lon, box.lat)
            if d_old is not None and d_old <= tol:
                ancla = "linea"
        if ancla is None:
            continue

        if ancla == "A":
            destino = coords[0]
        elif ancla == "B":
            destino = coords[-1]
        else:
            destino = None
            # Si la caja estaba en un vértice que se movió, sigue a ESE vértice.
            for viejo, nuevo in cambios_vertices:
                if _metros_entre(box.lon, box.lat, viejo[0], viejo[1]) <= tol:
                    destino = nuevo
                    break
            if destino is None:
                _, destino = _punto_mas_cercano_en_linea(coords, box.lon, box.lat)
        if not destino:
            continue
        if abs(float(box.lon) - destino[0]) > 1e-10 or abs(float(box.lat) - destino[1]) > 1e-10:
            box.lon = float(destino[0])
            box.lat = float(destino[1])
            movidos.append(_info_punto_movido(box))
    return movidos


def _coord_de_paso_ruta(db, paso):
    if not isinstance(paso, dict):
        return None
    if paso.get("poste") is not None or paso.get("elemento") is not None:
        eid = _to_int(paso.get("poste") if paso.get("poste") is not None else paso.get("elemento"))
        el = _postes_por_id(db, [eid]).get(eid) if eid else None
        return _coord_de_elemento(el)
    if paso.get("punto") is not None:
        return _coord_guardada(paso.get("punto"))
    return None


def _actualizar_ruta_por_punto_movido(db, props, punto, lon_antes, lat_antes,
                                      es_ext_a, es_ext_b, es_intermedio, poste_ref):
    """
    Mantiene `trazado_ruta` coherente al mover una caja/manga anclada:
    el paso que representaba la caja (o su poste) pasa a apuntar al ELEMENTO
    VIVO `{"elemento": id}` — así el cable sigue a la caja en futuros recálculos.
    """
    ruta = props.get("trazado_ruta")
    if not isinstance(ruta, list) or not ruta:
        return False
    pid = _to_int(punto.id)
    ref = _to_int(poste_ref)
    viejo = [float(lon_antes), float(lat_antes)]
    tol = TOLERANCIA_ANCLAJE_M

    def _es_paso_del_punto(paso):
        if not isinstance(paso, dict):
            return False
        if pid and _to_int(paso.get("elemento")) == pid:
            return True
        if ref and _to_int(paso.get("poste")) == ref:
            return True
        c = _coord_de_paso_ruta(db, paso)
        if c and _metros_entre(c[0], c[1], viejo[0], viejo[1]) <= tol:
            return True
        return False

    nueva = [dict(p) if isinstance(p, dict) else p for p in ruta]
    cambiado = False

    if es_ext_a:
        idx = next((i for i, p in enumerate(nueva) if _es_paso_del_punto(p)), None)
        if idx is None and nueva:
            # El extremo A es la primera punta de la geometría: si la ruta no tenía
            # un paso reconocible para la caja, el primero pasa a representarla.
            idx = 0
        if idx is not None:
            nueva[idx] = {"elemento": pid}
            j = idx + 1
            while j < len(nueva):
                c = _coord_de_paso_ruta(db, nueva[j])
                if c and _metros_entre(c[0], c[1], viejo[0], viejo[1]) <= tol:
                    del nueva[j]
                else:
                    break
            cambiado = True

    if es_ext_b:
        idx = None
        for i in range(len(nueva) - 1, -1, -1):
            if _es_paso_del_punto(nueva[i]):
                idx = i
                break
        if idx is None and nueva:
            idx = len(nueva) - 1
        if idx is not None:
            nueva[idx] = {"elemento": pid}
            j = idx - 1
            while j >= 0:
                c = _coord_de_paso_ruta(db, nueva[j])
                if c and _metros_entre(c[0], c[1], viejo[0], viejo[1]) <= tol:
                    del nueva[j]
                    j -= 1
                else:
                    break
            cambiado = True

    if es_intermedio and not es_ext_a and not es_ext_b:
        ya_apunta = any(
            isinstance(p, dict) and _to_int(p.get("elemento")) == pid
            for p in nueva
        )
        if not ya_apunta:
            for i, paso in enumerate(nueva):
                if _es_paso_del_punto(paso):
                    nueva[i] = {"elemento": pid}
                    cambiado = True

    if cambiado:
        props["trazado_ruta"] = nueva
    return cambiado


def actualizar_cables_por_punto_movido(db, punto, lon_antes=None, lat_antes=None):
    """
    Arrastra la geometría de los cables anclados a una caja/manga movida.

    - Si la caja es extremo A/B del cable: mueve esa punta del LineString y
      actualiza a qué elemento apunta el paso de la ruta.
    - Si la caja cuelga de un poste intermedio de la ruta: mueve el vértice de
      ese poste a la nueva posición de la caja (el cable pasa por la caja).

    Devuelve los cables tocados con el MISMO contrato que
    `recalcular_cables_del_poste` (incluye `coords` para repintar el mapa).
    """
    import app.models.ftth_models as fisicos
    from sqlalchemy.orm.attributes import flag_modified

    if punto is None or punto.id is None or punto.lon is None or punto.lat is None:
        return []
    pid = _to_int(punto.id)
    if not pid:
        return []
    nueva_lon, nueva_lat = float(punto.lon), float(punto.lat)
    if lon_antes is None:
        lon_antes = nueva_lon
    if lat_antes is None:
        lat_antes = nueva_lat
    lon_antes, lat_antes = float(lon_antes), float(lat_antes)
    poste_ref = _to_int(punto.poste_ref_id)
    tol = TOLERANCIA_ANCLAJE_M

    candidatos = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == punto.proyecto_id,
            fisicos.FtthElemento.id != punto.id,
            fisicos.FtthElemento.categoria.in_(["cables", "ductos", "ducto"]),
        )
        .order_by(fisicos.FtthElemento.id)
        .all()
    )

    tocados = []
    for cable in candidatos:
        coords = _coords_normalizadas(cable.coords_json)
        if len(coords) < 2:
            continue
        props = dict(cable.propiedades_instancia or {})
        es_ext_a = _to_int(cable.extremo_A_id) == pid
        es_ext_b = _to_int(cable.extremo_B_id) == pid
        ids_ruta = set(_ids_nodos_de_cable(db, cable))
        en_ruta_caja = pid in ids_ruta
        en_ruta_poste = bool(poste_ref and poste_ref in ids_ruta)
        d_old, _ = _punto_mas_cercano_en_linea(coords, lon_antes, lat_antes)
        cerca_old = d_old is not None and d_old <= tol
        es_intermedio = (not es_ext_a and not es_ext_b) and (
            en_ruta_caja or en_ruta_poste or (cerca_old and poste_ref is None)
        )
        if not (es_ext_a or es_ext_b or es_intermedio):
            continue

        nuevas = [list(c) for c in coords]
        movidos = 0
        if es_ext_a:
            if (abs(nuevas[0][0] - nueva_lon) > 1e-10
                    or abs(nuevas[0][1] - nueva_lat) > 1e-10):
                nuevas[0] = [nueva_lon, nueva_lat]
                movidos += 1
        if es_ext_b:
            if (abs(nuevas[-1][0] - nueva_lon) > 1e-10
                    or abs(nuevas[-1][1] - nueva_lat) > 1e-10):
                nuevas[-1] = [nueva_lon, nueva_lat]
                movidos += 1
        if es_intermedio:
            refs = [[lon_antes, lat_antes]]
            if poste_ref:
                f_poste = _postes_por_id(db, [poste_ref]).get(poste_ref)
                c_poste = _coord_de_elemento(f_poste)
                if c_poste:
                    refs.append(c_poste)
            for i, c in enumerate(nuevas):
                if any(_metros_entre(c[0], c[1], r[0], r[1]) <= tol for r in refs):
                    if (abs(c[0] - nueva_lon) > 1e-10
                            or abs(c[1] - nueva_lat) > 1e-10):
                        nuevas[i] = [nueva_lon, nueva_lat]
                        movidos += 1
        # Si el cable YA pasa exactamente por la nueva posición (p. ej. el poste
        # se movió y el cable se recalculó con él), no se toca su ruta.
        if not movidos:
            continue

        cable.coords_json = nuevas
        flag_modified(cable, "coords_json")
        if _actualizar_ruta_por_punto_movido(
            db, props, punto, lon_antes, lat_antes,
            es_ext_a, es_ext_b, es_intermedio, poste_ref,
        ):
            cable.propiedades_instancia = props
            flag_modified(cable, "propiedades_instancia")
        else:
            props = dict(cable.propiedades_instancia or {})

        # El resto de cajas/mangas ancladas a este mismo cable también quedan
        # sobre la línea nueva (no se desalinean al arrastrar el cable).
        otros = sincronizar_puntos_anclados_al_cable(
            db, cable, coords_anteriores=coords
        )
        deducidos = postes_de_la_geometria(db, cable.proyecto_id, cable.coords_json)
        if deducidos:
            props["postes_intermedios"] = deducidos
            cable.propiedades_instancia = props
            flag_modified(cable, "propiedades_instancia")

        tocados.append({
            "cable_id": cable.id,
            "vertices": len(_coords_normalizadas(cable.coords_json)),
            "vertices_movidos": movidos,
            "postes_intermedios": props.get("postes_intermedios"),
            "modo": "punto_anclado",
            "coords": _coords_normalizadas(cable.coords_json),
            "puntos_anclados": otros,
        })
    return tocados


def poste_anclado_de_punto(db, punto):
    """Elemento poste al que est? montado `punto` (o None)."""
    if punto is None or not _es_anclable_al_poste(punto.categoria):
        return None
    ref = _to_int(punto.poste_ref_id)
    if not ref:
        return None
    return _postes_por_id(db, [ref]).get(ref)


def distancia_a_poste_anclado(db, punto, lon, lat):
    """
    (poste, distancia_m) desde (lon, lat) al poste al que est? anclado `punto`.
    None si el punto no est? anclado a un poste existente.
    """
    padre = poste_anclado_de_punto(db, punto)
    if padre is None or padre.lon is None or padre.lat is None:
        return None
    return padre, _metros_entre(lon, lat, padre.lon, padre.lat)


def reanclar_punto_movido(db, punto):
    """
    Regla de anclaje al mover un elemento hijo (caja/manga/reserva/armario).

    - Un punto YA anclado a un poste conserva su anclaje: el l?mite de
      movimiento (`LIMITE_MOVIMIENTO_ANCLADO_M`) se valida antes de mover.
    - Un punto sin anclaje que queda dentro de la tolerancia de un poste se
      ancla autom?ticamente a ESE poste.
    Devuelve True si cambi? `poste_ref_id`.
    """
    if punto is None or punto.id is None or punto.lon is None or punto.lat is None:
        return False
    if not _es_anclable_al_poste(punto.categoria):
        return False
    if _to_int(punto.poste_ref_id):
        return False
    nuevo = poste_mas_cercano(db, punto.proyecto_id, punto.lon, punto.lat)
    if nuevo is None:
        return False
    punto.poste_ref_id = nuevo
    return True


def mover_puntos_anclados_al_poste(db, poste, lon_antes=None, lat_antes=None):
    """
    Mueve con el poste las cajas/mangas y reservas montadas en él (`poste_ref_id`).

    Devuelve [{elemento, lon_antes, lat_antes}] para que quien llama pueda
    arrastrar después los cables anclados a esas cajas (p. ej. los que usaban un
    punto libre en vez de `{"poste": id}` en su trazado).
    """
    import app.models.ftth_models as fisicos

    if poste is None or poste.id is None or poste.lon is None or poste.lat is None:
        return []
    filas = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == poste.proyecto_id,
            fisicos.FtthElemento.poste_ref_id == poste.id,
            fisicos.FtthElemento.id != poste.id,
        )
        .all()
    )
    movidos = []
    for box in filas:
        if not _es_anclable_al_poste(box.categoria):
            continue
        old_lon, old_lat = box.lon, box.lat
        if old_lon is None or old_lat is None:
            continue
        if abs(float(old_lon) - float(poste.lon)) <= 1e-10 and abs(float(old_lat) - float(poste.lat)) <= 1e-10:
            continue
        box.lon = float(poste.lon)
        box.lat = float(poste.lat)
        movidos.append({"elemento": box, "lon_antes": old_lon, "lat_antes": old_lat})
    return movidos


def recalcular_cables_del_poste(db, poste, lon_antes=None, lat_antes=None):
    """
    Rehace la geometría de los cables que PASAN por ese poste.

    Cubre los DOS casos que hay en la base:

    a) Cable con ruta guardada (`trazado_ruta`): se rearma la geometría desde la
       ruta, que lee la lat/lon ACTUAL de cada poste.
    b) Cable ya existente (aunque no tenga `postes_intermedios`, que es el caso de
       los que se trazaron antes de la función): se detecta por su PROPIA
       geometría — los vértices que estaban en la posición VIEJA del poste se mueven
       a la nueva — y además se le deduce `postes_intermedios` para que quede
       explícito de aquí en adelante.

    Devuelve la lista de cables tocados: [{cable_id, vertices, vertices_movidos,
    postes_intermedios, modo}].
    """
    import app.models.ftth_models as fisicos
    from sqlalchemy.orm.attributes import flag_modified

    if poste is None or poste.id is None:
        return []

    objetivo = _to_int(poste.id)
    if not objetivo:
        return []

    candidatos = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == poste.proyecto_id,
            fisicos.FtthElemento.id != poste.id,
            fisicos.FtthElemento.categoria.in_(["cables", "ductos", "ducto"]),
        )
        .all()
    )

    tocados = []
    for cable in candidatos:
        coords = cable.coords_json
        if not isinstance(coords, list) or len(coords) < 2:
            continue
        coords_antes = _coords_normalizadas(coords)
        props = dict(cable.propiedades_instancia or {})

        # ¿está el poste en la ruta guardada? (ruta paso a paso o lista de postes)
        ids = props.get("postes_intermedios")
        ids = ids if isinstance(ids, list) else []
        ruta = props.get("trazado_ruta")
        ruta = ruta if isinstance(ruta, list) else []
        en_ruta = objetivo in [_to_int(i) for i in ids]
        if not en_ruta:
            en_ruta = any(isinstance(p, dict) and _to_int(p.get("poste")) == objetivo
                          for p in ruta)

        # La prueba definitiva: vértices del cable EN la posición vieja del poste
        es_extremo_a = _to_int(cable.extremo_A_id) == objetivo
        es_extremo_b = _to_int(cable.extremo_B_id) == objetivo
        en_extremo = es_extremo_a or es_extremo_b

        # La prueba definitiva: vertices del cable EN la posicion vieja del elemento
        nuevas, movidos = mover_vertices_del_poste(
            coords, lon_antes, lat_antes, poste.lon, poste.lat)
        if not en_ruta and not en_extremo and not movidos:
            continue   # este cable no pasa por este elemento

        if not movidos and en_extremo and coords:
            nuevas = [list(c) for c in coords]
            if es_extremo_a and len(nuevas) > 0:
                nuevas[0] = [poste.lon, poste.lat]
                movidos += 1
            if es_extremo_b and len(nuevas) > 0:
                nuevas[-1] = [poste.lon, poste.lat]
                movidos += 1

        if ruta:
            # (a) Ruta explicita: se rearma completa con los postes EN VIVO
            rearmadas = geometria_desde_trazado(db, props, coords)
            if len(rearmadas) >= 2:
                cable.coords_json = rearmadas
                flag_modified(cable, "coords_json")
            modo = "ruta"
        else:
            # (b) Cable existente: se mueven sus vértices (la forma queda intacta)
            if not movidos:
                # Menciona el poste pero no tiene vértices en su posición anterior
                # (geometría editada a mano o movida por una versión vieja): se avisa
                # y NO se toca nada, para no inventar por dónde iba.
                print(f"[geometria]    cable {cable.id}: menciona el poste {objetivo} pero "
                      f"no tiene vértices en su posición anterior -> no se toca", flush=True)
                continue
            cable.coords_json = nuevas
            flag_modified(cable, "coords_json")
            modo = "vertices"

        # La lista queda explícita a partir de ahora (en orden de recorrido)
        deducidos = postes_de_la_geometria(db, cable.proyecto_id, cable.coords_json)
        if deducidos:
            props["postes_intermedios"] = deducidos
        cable.propiedades_instancia = props
        flag_modified(cable, "propiedades_instancia")

        # Las cajas/mangas ancladas al cable se recolocan sobre la línea nueva:
        # al mover un poste/vértice del trazado nunca deben quedarse fuera.
        puntos_anclados = sincronizar_puntos_anclados_al_cable(
            db, cable, coords_anteriores=coords_antes
        )

        tocados.append({
            "cable_id": cable.id,
            "vertices": len(_coords_normalizadas(cable.coords_json)),
            "vertices_movidos": movidos,
            "postes_intermedios": props.get("postes_intermedios"),
            "modo": modo,
            # Geometría NUEVA lista para pintar: el navegador la usa para repintar la
            # línea al instante con la misma respuesta, sin depender de otra petición.
            "coords": _coords_normalizadas(cable.coords_json),
            "puntos_anclados": puntos_anclados,
        })
    return tocados


