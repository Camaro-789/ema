"""Lógica de dominio para Catálogo de Insumos, Recorte Geométrico BOM, Plantillas y Fichas."""
from __future__ import annotations

import math
from typing import Any

from shapely.geometry import LineString, MultiLineString, Point, Polygon, shape
from shapely.geometry.base import BaseGeometry
from sqlalchemy.orm import Session

from app.domain import estados
from app.models import ftth_logica as logica
from app.models import ftth_models as fisicos
from app.models.costos import (
    DocumentoPlantilla,
    EmpresaPerfil,
    Insumo,
    InsumoCategoria,
    InsumoPrecio,
    MonedaTasa,
    ReglaConsumo,
)

RADIO_TIERRA_M = 6371008.8

TIPOS_DOCUMENTO = (
    "cotizacion",
    "lista_materiales",
    "ficha_caja",
    "ficha_manga",
    "ficha_armario",
    "informe_zona",
)

CHECKLIST_DEFECTO = {
    "ficha_caja": [
        "Verificar sellado hermético y fijación en poste",
        "Etiquetado externo e interno legible",
        "Verificar holgura/reserva de cables y sangrados",
        "Confirmar potencia óptica en splitter y puertos activos",
    ],
    "ficha_manga": [
        "Verificar cierre hermético y prensaestopas",
        "Identificar bandejas y tubos holgados TIA-598",
        "Confirmar radios mínimos de curvatura",
        "Validar continuidad de fusiones de paso y derivación",
    ],
    "ficha_armario": [
        "Verificar cerradura, ventilación y puesta a tierra",
        "Validar ordenamiento de patchcords y bandejas ODF",
        "Confirmar potencia de salida PON en OLT",
        "Verificar etiquetado de cables troncales y distribución",
    ],
}


def _bloque(bid: str, tipo: str, titulo: str, orden: int, visible: bool = True, **extra: Any) -> dict[str, Any]:
    return {"id": bid, "tipo": tipo, "titulo": titulo, "visible": visible, "orden": orden, **extra}


def plantilla_config_defecto(tipo_documento: str) -> dict[str, Any]:
    if tipo_documento == "cotizacion":
        bloques = [
            _bloque("b1", "resumen_ejecutivo", "Resumen ejecutivo de la zona", 1),
            _bloque("b2", "tabla_bom_costos", "Presupuesto desglosado (BOM)", 2, mostrarPrecios=True),
            _bloque("b3", "desglose_elementos", "Elementos incluidos en el polígono", 3),
            _bloque("b4", "croquis_mapa_o_diagrama", "Croquis esquemático", 4),
            _bloque("b5", "notas_terminos", "Notas y condiciones comerciales", 5),
            _bloque("b6", "firmas", "Firmas y conformidad", 6),
        ]
    elif tipo_documento == "lista_materiales":
        bloques = [
            _bloque("b1", "resumen_ejecutivo", "Resumen técnico del área", 1),
            _bloque("b2", "tabla_materiales_tecnico_sin_precios", "Lista de materiales (sin precios)", 2, mostrarPrecios=False),
            _bloque("b3", "desglose_elementos", "Conteo de elementos por categoría", 3),
            _bloque("b4", "checklist_campo", "Checklist de despacho", 4),
            _bloque("b5", "firmas", "Entrega y recepción", 5),
        ]
    elif tipo_documento in ("ficha_caja", "ficha_manga", "ficha_armario"):
        bloques = [
            _bloque("b1", "resumen_ejecutivo", "Datos generales del elemento", 1),
            _bloque("b2", "croquis_mapa_o_diagrama", "Croquis esquemático", 2),
            _bloque("b3", "matriz_puertos_fusiones", "Matriz de puertos, splitters y fusiones", 3),
            _bloque("b4", "tabla_materiales_tecnico_sin_precios", "Cables y equipos instalados", 4, mostrarPrecios=False),
            _bloque("b5", "checklist_campo", "Checklist de verificación en campo", 5),
            _bloque("b6", "firmas", "Firma técnico / supervisor", 6),
        ]
    else:
        bloques = [
            _bloque("b1", "resumen_ejecutivo", "Resumen ejecutivo", 1),
            _bloque("b2", "desglose_elementos", "Desglose de elementos", 2),
            _bloque("b3", "croquis_mapa_o_diagrama", "Croquis de zona", 3),
            _bloque("b4", "notas_terminos", "Observaciones", 4),
            _bloque("b5", "firmas", "Validación", 5),
        ]

    return {
        "encabezado": {
            "mostrarLogo": True,
            "mostrarDatosFiscales": True,
            "mostrarFolio": True,
            "mostrarFecha": True,
            "tituloDocumento": tipo_documento.replace("_", " ").upper(),
        },
        "metadatos": {
            "proyecto": True,
            "cliente": False,
            "areaPerimetro": True,
            "gps": tipo_documento.startswith("ficha_"),
            "tecnico": tipo_documento.startswith("ficha_"),
            "vigencia": tipo_documento == "cotizacion",
        },
        "bloques": bloques,
        "firmas": {
            "habilitado": True,
            "izquierda": "Elaborado por",
            "derecha": "Aprobado por",
        },
        "qr": {
            "habilitado": True,
            "etiqueta": "Verificación de documento",
        },
        "piePagina": "Documento generado por MapOLT / FiberMap.",
        "notas": "Precios y cantidades sujetos a las condiciones del proyecto.",
        "checklist": list(CHECKLIST_DEFECTO.get(tipo_documento, [])),
    }


def normalizar_categoria_ftth(cat: str | None) -> str:
    raw = str(cat or "").strip().lower()
    if raw in ("post", "postes", "pole", "poles", "poste"):
        return "poste"
    if raw in ("caja", "cajas", "nap", "cto", "caja-nap", "caja_nap", "cajanap"):
        return "cajanap"
    if raw in ("manga", "mangas"):
        return "manga"
    if raw in ("cable", "cables", "fibra", "fibras"):
        return "cables"
    if raw in ("ducto", "ductos"):
        return "ducto"
    if raw in ("armario", "armarios", "pop"):
        return "armario"
    if raw in ("switch", "switches"):
        return "switches"
    if raw in ("splitter", "splitters"):
        return "splitter"
    if raw in ("empalme", "empalmes", "fusion", "fusiones"):
        return "fusion"
    if raw in ("odf", "odfs"):
        return "odf"
    if raw in ("olt", "olts"):
        return "olt"
    if raw in ("luminaria", "luminarias"):
        return "luminaria"
    if raw in ("reserva", "reservas"):
        return "reserva"
    return raw


def _haversine_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    lon1, lat1 = a
    lon2, lat2 = b
    r_lat1 = math.radians(lat1)
    r_lat2 = math.radians(lat2)
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    h = math.sin(d_lat / 2) ** 2 + math.cos(r_lat1) * math.cos(r_lat2) * math.sin(d_lon / 2) ** 2
    return RADIO_TIERRA_M * 2 * math.atan2(math.sqrt(h), math.sqrt(max(0.0, 1.0 - h)))


def _longitud_geometria_m(geom: BaseGeometry | None) -> float:
    if geom is None or geom.is_empty:
        return 0.0
    if isinstance(geom, LineString):
        coords = list(geom.coords)
        return sum(
            _haversine_m((float(coords[i - 1][0]), float(coords[i - 1][1])), (float(coords[i][0]), float(coords[i][1])))
            for i in range(1, len(coords))
        )
    if isinstance(geom, MultiLineString):
        return sum(_longitud_geometria_m(part) for part in geom.geoms)
    if hasattr(geom, "geoms"):
        return sum(_longitud_geometria_m(part) for part in geom.geoms)
    return 0.0


def parsear_poligono_shapely(poligono_geojson: dict[str, Any] | None) -> Polygon | None:
    if not poligono_geojson or not isinstance(poligono_geojson, dict):
        return None
    try:
        geom = shape(poligono_geojson)
        if not geom.is_valid:
            geom = geom.buffer(0)
        if geom.is_empty:
            return None
        return geom
    except Exception:
        return None


def area_perimetro_poligono(poly: Polygon | None) -> tuple[float, float]:
    if poly is None or poly.is_empty or not hasattr(poly, "exterior"):
        return 0.0, 0.0
    coords = list(poly.exterior.coords)
    if len(coords) < 4:
        return 0.0, 0.0
    lat_ref = sum(p[1] for p in coords[:-1]) / max(1, len(coords) - 1)
    m_lat = 111132.92
    m_lon = 111412.84 * math.cos(math.radians(lat_ref))
    lon0, lat0 = coords[0][0], coords[0][1]
    suma = 0.0
    for i in range(len(coords) - 1):
        x1 = (coords[i][0] - lon0) * m_lon
        y1 = (coords[i][1] - lat0) * m_lat
        x2 = (coords[i + 1][0] - lon0) * m_lon
        y2 = (coords[i + 1][1] - lat0) * m_lat
        suma += x1 * y2 - x2 * y1
    area_m2 = abs(suma) / 2.0
    perim_m = _longitud_geometria_m(LineString(coords))
    return round(area_m2, 2), round(perim_m, 2)


def recortar_linea_en_poligono_m(coords: Any, poly: BaseGeometry | None) -> tuple[float, float]:
    """Devuelve (metros_dentro_poligono, metros_totales) recortando con Shapely."""
    if not isinstance(coords, list) or len(coords) < 2:
        return 0.0, 0.0
    pts = []
    for p in coords:
        if isinstance(p, (list, tuple)) and len(p) >= 2:
            try:
                pts.append((float(p[0]), float(p[1])))
            except (TypeError, ValueError):
                continue
    if len(pts) < 2:
        return 0.0, 0.0
    line = LineString(pts)
    total_m = _longitud_geometria_m(line)
    if poly is None or poly.is_empty:
        return 0.0, total_m
    if not line.intersects(poly):
        return 0.0, total_m
    recorte = line.intersection(poly)
    dentro_m = _longitud_geometria_m(recorte)
    return min(dentro_m, total_m), total_m


def punto_en_poligono(lon: float | None, lat: float | None, poly: BaseGeometry | None) -> bool:
    if lon is None or lat is None or poly is None or poly.is_empty:
        return False
    pt = Point(float(lon), float(lat))
    return bool(poly.covers(pt))


def asegurar_empresa_perfil(db: Session, tenant_id: int) -> EmpresaPerfil:
    perfil = db.query(EmpresaPerfil).filter(EmpresaPerfil.tenant_id == tenant_id).first()
    if not perfil:
        perfil = EmpresaPerfil(tenant_id=tenant_id, razon_social="Empresa FTTH")
        db.add(perfil)
        db.commit()
        db.refresh(perfil)
    return perfil


def asegurar_plantillas_base(db: Session, tenant_id: int) -> list[DocumentoPlantilla]:
    existentes = (
        db.query(DocumentoPlantilla)
        .filter(DocumentoPlantilla.tenant_id == tenant_id)
        .all()
    )
    tipos_presentes = {p.tipo_documento for p in existentes}
    creadas = False
    for tipo_doc in TIPOS_DOCUMENTO:
        if tipo_doc in tipos_presentes:
            continue
        nombre = {
            "cotizacion": "Cotización estándar",
            "lista_materiales": "Lista de materiales (sin precios)",
            "ficha_caja": "Ficha de campo Caja NAP",
            "ficha_manga": "Ficha de campo Manga",
            "ficha_armario": "Ficha de campo Armario / POP",
            "informe_zona": "Informe técnico de zona",
        }[tipo_doc]
        db.add(
            DocumentoPlantilla(
                tenant_id=tenant_id,
                tipo_documento=tipo_doc,
                nombre=nombre,
                predeterminada=True,
                config_json=plantilla_config_defecto(tipo_doc),
            )
        )
        creadas = True
    if creadas:
        db.commit()
        existentes = (
            db.query(DocumentoPlantilla)
            .filter(DocumentoPlantilla.tenant_id == tenant_id)
            .order_by(DocumentoPlantilla.tipo_documento.asc(), DocumentoPlantilla.id.asc())
            .all()
        )
    return existentes


def seed_mvp_costos(db: Session, tenant_id: int) -> dict[str, int]:
    """Carga idempotente de categorías, tasas, insumos, precios y reglas MVP."""
    asegurar_empresa_perfil(db, tenant_id)
    asegurar_plantillas_base(db, tenant_id)

    tasas_base = [
        ("USD", "VES", 45.0, "referencia_mvp"),
        ("USD", "COP", 4100.0, "referencia_mvp"),
        ("VES", "USD", round(1.0 / 45.0, 6), "referencia_mvp"),
        ("COP", "USD", round(1.0 / 4100.0, 6), "referencia_mvp"),
    ]
    tasas_creadas = 0
    for ori, dst, valor, fuente in tasas_base:
        existe = (
            db.query(MonedaTasa)
            .filter(
                MonedaTasa.tenant_id == tenant_id,
                MonedaTasa.moneda_origen == ori,
                MonedaTasa.moneda_destino == dst,
                MonedaTasa.activa.is_(True),
            )
            .first()
        )
        if not existe:
            db.add(MonedaTasa(tenant_id=tenant_id, moneda_origen=ori, moneda_destino=dst, tasa=valor, fuente=fuente))
            tasas_creadas += 1

    cats_def = [
        ("cables", "Cables de fibra", 1),
        ("herrajes", "Herrajes y fijación", 2),
        ("cajas", "Cajas y mangas", 3),
        ("equipos", "Equipos y armarios", 4),
        ("empalmes", "Empalmes y consumibles", 5),
        ("mano_obra", "Mano de obra", 6),
    ]
    cat_map: dict[str, InsumoCategoria] = {}
    cats_creadas = 0
    for codigo, nombre, orden in cats_def:
        cat = (
            db.query(InsumoCategoria)
            .filter(InsumoCategoria.tenant_id == tenant_id, InsumoCategoria.codigo == codigo)
            .first()
        )
        if not cat:
            cat = InsumoCategoria(tenant_id=tenant_id, codigo=codigo, nombre=nombre, orden=orden)
            db.add(cat)
            db.flush()
            cats_creadas += 1
        cat_map[codigo] = cat

    insumos_def = [
        ("CAB-FO-GEN", "cables", "Cable fibra óptica exterior", "m", "carrete", 1000.0, 850.0),
        ("HER-FLEJE", "herrajes", "Fleje acero inoxidable (kit fijación)", "und", "und", 1.0, 1.5),
        ("HER-HERRAJE", "herrajes", "Herraje de retención / suspensión", "und", "und", 1.0, 3.2),
        ("CAJ-NAP-16", "cajas", "Caja NAP exterior 16 puertos", "und", "und", 1.0, 28.0),
        ("MAN-EMP-24", "cajas", "Manga de empalme 24/48 fibras", "und", "und", 1.0, 35.0),
        ("ARM-POP-STD", "equipos", "Armario / Gabinete POP", "und", "und", 1.0, 420.0),
        ("EMP-MANGA-T", "empalmes", "Manga termocontraíble de empalme", "und", "paquete", 100.0, 12.0),
        ("MO-POSTE", "mano_obra", "MO instalación/adecuación de poste", "und", "und", 1.0, 15.0),
        ("MO-TENDIDO", "mano_obra", "MO tendido aéreo de fibra", "m", "m", 1.0, 0.8),
        ("MO-CAJA", "mano_obra", "MO montaje y conectorización de caja NAP", "und", "und", 1.0, 18.0),
        ("MO-MANGA", "mano_obra", "MO montaje y cierre de manga", "und", "und", 1.0, 22.0),
        ("MO-ARMARIO", "mano_obra", "MO montaje de armario / POP", "und", "und", 1.0, 120.0),
        ("MO-EMPALME", "mano_obra", "MO fusión óptica por empalme", "und", "und", 1.0, 4.5),
    ]
    insumo_map: dict[str, Insumo] = {}
    insumos_creados = 0
    for sku, cat_cod, nombre, u_base, u_comp, factor, p_compra in insumos_def:
        ins = db.query(Insumo).filter(Insumo.tenant_id == tenant_id, Insumo.sku == sku).first()
        if not ins:
            ins = Insumo(
                tenant_id=tenant_id,
                categoria_id=cat_map[cat_cod].id,
                sku=sku,
                nombre=nombre,
                unidad_base=u_base,
                unidad_compra=u_comp,
                factor_conversion=factor,
            )
            db.add(ins)
            db.flush()
            precio_base = round(p_compra / max(factor, 0.0001), 6)
            db.add(
                InsumoPrecio(
                    tenant_id=tenant_id,
                    insumo_id=ins.id,
                    moneda="USD",
                    precio_compra=p_compra,
                    precio_base=precio_base,
                    observaciones="Precio inicial MVP",
                )
            )
            insumos_creados += 1
        insumo_map[sku] = ins

    reglas_def = [
        ("Flejes por poste (lado A + B)", "poste", "HER-FLEJE", "por_unidad", 2.0, "2 flejes (1 lado A + 1 lado B)", 0.0),
        ("Herrajes por poste", "poste", "HER-HERRAJE", "por_unidad", 2.0, "2 herrajes por poste", 0.0),
        ("MO poste", "poste", "MO-POSTE", "por_unidad", 1.0, "Mano de obra poste", 0.0),
        ("Cable FO dentro de polígono", "cables", "CAB-FO-GEN", "por_metro_cable", 1.0, "Tramo recortado al polígono", 5.0),
        ("MO tendido de fibra", "cables", "MO-TENDIDO", "por_metro_cable", 1.0, "Tendido por metro", 0.0),
        ("Caja NAP", "cajanap", "CAJ-NAP-16", "por_unidad", 1.0, "Insumo principal caja NAP", 0.0),
        ("Herrajes caja NAP", "cajanap", "HER-HERRAJE", "por_unidad", 1.0, "Fijación de caja NAP", 0.0),
        ("MO caja NAP", "cajanap", "MO-CAJA", "por_unidad", 1.0, "Instalación caja NAP", 0.0),
        ("Manga de empalme", "manga", "MAN-EMP-24", "por_unidad", 1.0, "Insumo principal manga", 0.0),
        ("Herrajes manga", "manga", "HER-HERRAJE", "por_unidad", 1.0, "Fijación de manga", 0.0),
        ("MO manga", "manga", "MO-MANGA", "por_unidad", 1.0, "Instalación manga", 0.0),
        ("Armario POP", "armario", "ARM-POP-STD", "por_unidad", 1.0, "Insumo principal armario", 0.0),
        ("MO armario POP", "armario", "MO-ARMARIO", "por_unidad", 1.0, "Instalación armario", 0.0),
        ("Consumible empalme", "fusion", "EMP-MANGA-T", "por_fusion", 1.0, "Protector de fusión", 0.0),
        ("MO empalme", "fusion", "MO-EMPALME", "por_fusion", 1.0, "Fusión óptica", 0.0),
    ]
    reglas_creadas = 0
    for nombre, obj_cat, sku, base, cant, etiq, merma in reglas_def:
        existe = (
            db.query(ReglaConsumo)
            .filter(ReglaConsumo.tenant_id == tenant_id, ReglaConsumo.nombre == nombre)
            .first()
        )
        if not existe:
            db.add(
                ReglaConsumo(
                    tenant_id=tenant_id,
                    nombre=nombre,
                    objetivo_categoria=obj_cat,
                    objetivo_tipo_id=None,
                    insumo_id=insumo_map[sku].id,
                    base_calculo=base,
                    cantidad_por_base=cant,
                    etiqueta_aplicacion=etiq,
                    merma_pct=merma,
                    aplica_estado="todos",
                )
            )
            reglas_creadas += 1

    db.commit()
    return {
        "categorias_creadas": cats_creadas,
        "insumos_creados": insumos_creados,
        "reglas_creadas": reglas_creadas,
        "tasas_creadas": tasas_creadas,
    }


def precio_vigente_insumo(insumo: Insumo) -> InsumoPrecio | None:
    if not insumo.precios:
        return None
    activos = [p for p in insumo.precios if p.vigente_hasta is None]
    lista = activos or list(insumo.precios)
    return max(lista, key=lambda p: p.id or 0)


def resolver_tasa(
    db: Session,
    tenant_id: int,
    moneda_origen: str,
    moneda_destino: str,
    tasa_override: float | None = None,
) -> float:
    ori = (moneda_origen or "USD").upper().strip()
    dst = (moneda_destino or "USD").upper().strip()
    if ori == dst:
        return 1.0
    if tasa_override is not None and tasa_override > 0:
        return float(tasa_override)
    directa = (
        db.query(MonedaTasa)
        .filter(
            MonedaTasa.tenant_id == tenant_id,
            MonedaTasa.moneda_origen == ori,
            MonedaTasa.moneda_destino == dst,
            MonedaTasa.activa.is_(True),
        )
        .order_by(MonedaTasa.id.desc())
        .first()
    )
    if directa and directa.tasa > 0:
        return float(directa.tasa)
    inversa = (
        db.query(MonedaTasa)
        .filter(
            MonedaTasa.tenant_id == tenant_id,
            MonedaTasa.moneda_origen == dst,
            MonedaTasa.moneda_destino == ori,
            MonedaTasa.activa.is_(True),
        )
        .order_by(MonedaTasa.id.desc())
        .first()
    )
    if inversa and inversa.tasa > 0:
        return round(1.0 / float(inversa.tasa), 8)
    return 1.0


def _seleccionar_reglas_para(
    reglas_activas: list[ReglaConsumo],
    categoria: str,
    tipo_id: int | None,
) -> list[ReglaConsumo]:
    de_cat = [r for r in reglas_activas if normalizar_categoria_ftth(r.objetivo_categoria) == categoria]
    especificas = [r for r in de_cat if tipo_id is not None and r.objetivo_tipo_id == tipo_id]
    if especificas:
        return especificas
    return [r for r in de_cat if r.objetivo_tipo_id is None]


def calcular_bom_poligono(
    db: Session,
    tenant_id: int,
    proyecto_id: int,
    poligono_geojson: dict[str, Any] | None,
    *,
    alcance: str = "todo",
    merma_global_pct: float = 0.0,
    moneda: str = "USD",
    tasa_override: float | None = None,
    impuesto_pct: float = 0.0,
) -> dict[str, Any]:
    poly = parsear_poligono_shapely(poligono_geojson)
    area_m2, perimetro_m = area_perimetro_poligono(poly)
    moneda_dst = (moneda or "USD").upper().strip()

    elementos = (
        db.query(fisicos.FtthElemento)
        .filter(fisicos.FtthElemento.proyecto_id == proyecto_id, fisicos.FtthElemento.tenant_id == tenant_id)
        .all()
    )
    tipos = {
        t.id: t
        for t in db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.proyecto_id == proyecto_id).all()
    }
    reglas = (
        db.query(ReglaConsumo)
        .filter(ReglaConsumo.tenant_id == tenant_id, ReglaConsumo.activo.is_(True))
        .all()
    )
    empalmes_por_nodo: dict[int, int] = {}
    for emp in (
        db.query(logica.FtthEmpalme)
        .filter(logica.FtthEmpalme.proyecto_id == proyecto_id)
        .all()
    ):
        empalmes_por_nodo[emp.nodo_id] = empalmes_por_nodo.get(emp.nodo_id, 0) + 1
    puertos_por_nodo: dict[int, int] = {}
    for p in (
        db.query(logica.FtthPuerto)
        .filter(logica.FtthPuerto.proyecto_id == proyecto_id)
        .all()
    ):
        puertos_por_nodo[p.elemento_id] = puertos_por_nodo.get(p.elemento_id, 0) + 1

    conteo_por_cat: dict[str, int] = {}
    cables_detalle: list[dict[str, Any]] = []
    acumulado: dict[tuple[int, str], dict[str, Any]] = {}
    tasas_usadas: dict[str, float] = {}
    total_metros_dentro = 0.0
    total_metros_completos = 0.0

    for el in elementos:
        cat = normalizar_categoria_ftth(el.categoria)
        inst = el.propiedades_instancia or {}
        est = estados.leer_estado(el.categoria, inst)
        es_implantado = bool(est["implantado"])
        if alcance == "solo_pendientes" and es_implantado:
            continue

        es_lineal = cat in ("cables", "ducto")
        metros_dentro = 0.0
        metros_total = 0.0
        if es_lineal:
            metros_dentro, metros_total = recortar_linea_en_poligono_m(el.coords_json, poly)
            if metros_dentro <= 0.0:
                continue
        else:
            if not punto_en_poligono(el.lon, el.lat, poly):
                continue

        conteo_por_cat[cat] = conteo_por_cat.get(cat, 0) + 1
        tipo_obj = tipos.get(el.tipo_id)
        if cat == "cables":
            total_metros_dentro += metros_dentro
            total_metros_completos += metros_total
            cables_detalle.append({
                "id": el.id,
                "nombre": inst.get("nombre") or (tipo_obj.nombre_id if tipo_obj else f"Cable #{el.id}"),
                "tipo_id": el.tipo_id,
                "tipo_nombre": tipo_obj.nombre_id if tipo_obj else "Sin plantilla",
                "metros_dentro": round(metros_dentro, 2),
                "metros_completos": round(metros_total, 2),
            })

        reglas_el = _seleccionar_reglas_para(reglas, cat, el.tipo_id)
        if cat in ("cajanap", "manga", "armario"):
            n_fus = empalmes_por_nodo.get(el.id, 0)
            if n_fus > 0:
                reglas_el = list(reglas_el) + _seleccionar_reglas_para(reglas, "fusion", None)

        for r in reglas_el:
            if r.aplica_estado == "solo_pendientes" and es_implantado:
                continue
            if r.aplica_estado == "solo_implantados" and not es_implantado:
                continue
            insumo = r.insumo
            if not insumo or not insumo.activo:
                continue

            if r.base_calculo == "por_metro_cable":
                if not es_lineal:
                    continue
                base_qty = metros_dentro * float(r.cantidad_por_base or 0.0)
            elif r.base_calculo == "por_puerto":
                base_qty = float(puertos_por_nodo.get(el.id, 0)) * float(r.cantidad_por_base or 0.0)
            elif r.base_calculo == "por_fusion":
                base_qty = float(empalmes_por_nodo.get(el.id, 0)) * float(r.cantidad_por_base or 0.0)
            elif r.base_calculo == "fijo_zona":
                base_qty = float(r.cantidad_por_base or 0.0)
            else:
                base_qty = float(r.cantidad_por_base or 0.0)

            if base_qty <= 0:
                continue

            merma_linea = float(r.merma_pct or 0.0)
            if cat == "cables" and r.base_calculo == "por_metro_cable":
                merma_linea = max(merma_linea, float(merma_global_pct or 0.0))
            elif float(merma_global_pct or 0.0) > 0 and merma_linea == 0:
                merma_linea = float(merma_global_pct or 0.0)

            precio_obj = precio_vigente_insumo(insumo)
            moneda_ori = (precio_obj.moneda if precio_obj else "USD").upper()
            precio_base_ori = float(precio_obj.precio_base if precio_obj else 0.0)
            tasa = resolver_tasa(db, tenant_id, moneda_ori, moneda_dst, tasa_override)
            tasas_usadas[f"{moneda_ori}->{moneda_dst}"] = tasa
            precio_unit_dst = round(precio_base_ori * tasa, 6)

            clave = (insumo.id, r.etiqueta_aplicacion or r.nombre)
            if clave not in acumulado:
                cat_ins = insumo.categoria.nombre if insumo.categoria else "General"
                acumulado[clave] = {
                    "insumo_id": insumo.id,
                    "categoria_snapshot": cat_ins,
                    "sku_snapshot": insumo.sku,
                    "nombre_snapshot": insumo.nombre,
                    "unidad_snapshot": insumo.unidad_base,
                    "cantidad_base": 0.0,
                    "merma_pct": merma_linea,
                    "precio_unitario_snapshot": precio_unit_dst,
                    "moneda_origen": moneda_ori,
                    "origen_regla_json": {
                        "regla_id": r.id,
                        "regla_nombre": r.nombre,
                        "etiqueta_aplicacion": r.etiqueta_aplicacion,
                        "objetivo_categoria": r.objetivo_categoria,
                        "objetivo_tipo_id": r.objetivo_tipo_id,
                        "prioridad": "subtipo" if r.objetivo_tipo_id is not None else "categoria",
                        "factor_conversion": insumo.factor_conversion,
                        "unidad_compra": insumo.unidad_compra,
                    },
                    "es_manual": False,
                }
            if r.base_calculo == "fijo_zona":
                acumulado[clave]["cantidad_base"] = max(acumulado[clave]["cantidad_base"], base_qty)
            else:
                acumulado[clave]["cantidad_base"] += base_qty

    lineas: list[dict[str, Any]] = []
    por_categoria: dict[str, dict[str, Any]] = {}
    subtotal = 0.0
    for idx, item in enumerate(acumulado.values(), start=1):
        cant_base = round(float(item["cantidad_base"]), 2)
        merma = round(float(item["merma_pct"]), 2)
        cant_final = round(cant_base * (1.0 + merma / 100.0), 2)
        sub = round(cant_final * float(item["precio_unitario_snapshot"]), 2)
        subtotal += sub
        linea = {
            **item,
            "cantidad_base": cant_base,
            "merma_pct": merma,
            "cantidad_final": cant_final,
            "subtotal_visualizacion": sub,
            "orden": idx,
        }
        lineas.append(linea)
        cat_nom = linea["categoria_snapshot"]
        grp = por_categoria.setdefault(cat_nom, {"categoria": cat_nom, "subtotal": 0.0, "lineas": []})
        grp["subtotal"] = round(grp["subtotal"] + sub, 2)
        grp["lineas"].append(linea)

    subtotal = round(subtotal, 2)
    total = round(subtotal * (1.0 + float(impuesto_pct or 0.0) / 100.0), 2)

    return {
        "proyecto_id": proyecto_id,
        "area_m2": area_m2,
        "perimetro_m": perimetro_m,
        "alcance_filtro": alcance,
        "merma_global_pct": float(merma_global_pct or 0.0),
        "moneda_visualizacion": moneda_dst,
        "tasa_snapshot": tasas_usadas or {f"{moneda_dst}->{moneda_dst}": 1.0},
        "subtotal": subtotal,
        "impuesto_pct": float(impuesto_pct or 0.0),
        "total": total,
        "resumen_poligono_json": {
            "conteo_por_categoria": conteo_por_cat,
            "cables_metros_dentro": round(total_metros_dentro, 2),
            "cables_metros_completos": round(total_metros_completos, 2),
            "cables_detalle": cables_detalle,
        },
        "lineas": lineas,
        "por_categoria": list(por_categoria.values()),
    }


def construir_ficha_elemento(db: Session, el: fisicos.FtthElemento) -> dict[str, Any]:
    cat = normalizar_categoria_ftth(el.categoria)
    inst = el.propiedades_instancia or {}
    tipo_obj = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.id == el.tipo_id).first()
    dispositivos = (
        db.query(logica.FtthDispositivo)
        .filter(logica.FtthDispositivo.elemento_id == el.id)
        .order_by(logica.FtthDispositivo.id.asc())
        .all()
    )
    puertos = (
        db.query(logica.FtthPuerto)
        .filter(logica.FtthPuerto.elemento_id == el.id)
        .order_by(logica.FtthPuerto.dispositivo_id.asc(), logica.FtthPuerto.puerto_no.asc())
        .all()
    )
    empalmes = (
        db.query(logica.FtthEmpalme)
        .filter(logica.FtthEmpalme.nodo_id == el.id)
        .order_by(logica.FtthEmpalme.slot.asc(), logica.FtthEmpalme.id.asc())
        .all()
    )
    cables_db = (
        db.query(fisicos.FtthElemento)
        .filter(
            fisicos.FtthElemento.proyecto_id == el.proyecto_id,
            fisicos.FtthElemento.categoria == "cables",
            (fisicos.FtthElemento.extremo_A_id == el.id) | (fisicos.FtthElemento.extremo_B_id == el.id),
        )
        .all()
    )
    tipo_doc = "ficha_armario" if cat == "armario" else ("ficha_manga" if cat == "manga" else "ficha_caja")
    est = estados.leer_estado(el.categoria, inst)

    cables = [
        {
            "id": c.id,
            "nombre": (c.propiedades_instancia or {}).get("nombre") or f"Cable #{c.id}",
            "lado": "A" if c.extremo_A_id == el.id else "B",
            "reserva_m": float(c.reserva_A_m if c.extremo_A_id == el.id else c.reserva_B_m or 0.0),
        }
        for c in cables_db
    ]
    libres = sum(1 for p in puertos if p.estado == "libre")
    ocupados = sum(1 for p in puertos if p.estado == "ocupado")
    reservados = sum(1 for p in puertos if p.estado == "reservado")

    return {
        "elemento_id": el.id,
        "proyecto_id": el.proyecto_id,
        "categoria": cat,
        "tipo_documento": tipo_doc,
        "nombre": inst.get("nombre") or (tipo_obj.nombre_id if tipo_obj else f"{cat} #{el.id}"),
        "tipo_nombre": tipo_obj.nombre_id if tipo_obj else "Sin plantilla",
        "estado": est.get("estado", "implantado"),
        "estado_label": est.get("estado_label", "Implantado"),
        "lat": el.lat,
        "lon": el.lon,
        "cables": cables,
        "dispositivos": [
            {
                "id": d.id,
                "tipo": d.tipo,
                "serie": d.serie or "",
                "division": d.division or "",
                "puertos_in": d.puertos_in or 0,
                "puertos_out": d.puertos_out or 0,
                "atenuacion_db": d.atenuacion_db,
                "estado": d.estado,
            }
            for d in dispositivos
        ],
        "puertos": [
            {
                "id": p.id,
                "dispositivo_id": p.dispositivo_id,
                "direccion": p.direccion,
                "puerto_no": p.puerto_no,
                "tipo_conector": p.tipo_conector or "",
                "estado": p.estado,
                "etiqueta": p.etiqueta or "",
            }
            for p in puertos
        ],
        "empalmes": [
            {
                "id": e.id,
                "slot": e.slot,
                "tipo": e.tipo,
                "etiqueta": e.etiqueta or "",
                "fibra_a_id": e.fibra_a_id,
                "fibra_b_id": e.fibra_b_id,
            }
            for e in empalmes
        ],
        "resumen_puertos": {
            "total": len(puertos),
            "libres": libres,
            "ocupados": ocupados,
            "reservados": reservados,
        },
        "checklist_defecto": list(CHECKLIST_DEFECTO.get(tipo_doc, [])),
    }
