"""Estados canónicos OZMap: normalización, colores y contrato de feature."""
from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace

from app.api.ftth_elementos import feature_from_elemento
from app.domain import estados


def test_caja_precedencia_y_alias_legados():
    assert estados.leer_estado("cajanap", {})["estado"] == "implantado"

    en_proyecto = estados.leer_estado("cajanap", {"estado_implantacion": "En Proyecto"})
    assert en_proyecto["estado"] == "en_proyecto"
    assert en_proyecto["en_proyecto"] is True
    assert en_proyecto["implantado"] is False
    assert en_proyecto["estado_label"] == "En proyecto"

    certificado = estados.leer_estado("armario", {"estado_implantacion": "certificado"})
    assert certificado["estado"] == "certificado"
    assert certificado["implantado"] is True
    assert certificado["certificado"] is True

    no_imp = estados.leer_estado("manga", {"estado_implantacion": "No Implantado"})
    assert no_imp["estado"] == "no_implantado"
    assert no_imp["estado_label"] == "No implantado"

    # El booleano canónico manda sobre textos viejos.
    por_flag = estados.leer_estado("cajanap", {
        "estado_implantacion": "Implantado",
        "implantado": False,
    })
    assert por_flag["estado"] == "no_implantado"


def test_normalizar_propiedades_sincroniza_claves_y_alias():
    norm = estados.normalizar_propiedades("cajanap", {
        "estado_implantacion": "En Proyecto",
        "nombre": "NAP-1",
    })
    assert norm["nombre"] == "NAP-1"
    assert norm["implantado"] is False
    assert norm["en_proyecto"] is True
    assert norm["draft"] is True
    assert norm["certificado"] is False
    assert norm["estado_implantacion"] == "En proyecto"
    assert norm["certificada"] is False


def test_cable_y_equipos_usan_estado_binario():
    assert estados.leer_estado("cables", {})["estado"] == "implantado"
    assert estados.leer_estado("splitter", {"implantado": "false"})["estado"] == "no_implantado"
    assert estados.leer_estado("olt", {"estado_implantacion": "No Implantado"})["estado"] == "no_implantado"

    norm = estados.normalizar_propiedades("olt", {"implantado": False})
    assert norm["implantado"] is False
    assert norm["estado_implantacion"] == "No implantado"
    assert norm["en_proyecto"] is False
    assert norm["certificado"] is False


def test_poste_usa_usable_y_licenciamiento():
    base = estados.leer_estado("poste", {})
    assert base["usable"] is True
    assert base["licensing_status"] == 0
    assert base["estado"] == "usable"

    rev = estados.leer_estado("poste", {
        "usable": False,
        "licensing_status": "en revisión",
        "licensing_protocol": "EXP-123",
    })
    assert rev["usable"] is False
    assert rev["estado"] == "no_usable"
    assert rev["licensing_status"] == 1
    assert rev["licensing_protocol"] == "EXP-123"

    norm = estados.normalizar_propiedades("poste", {"licensing": {"status": 2, "protocol": "P-9"}})
    assert norm["usable"] is True
    assert norm["licensing_status"] == 2
    assert norm["licensing_protocol"] == "P-9"
    assert norm["licensing"] == {"status": 2, "protocol": "P-9"}


def test_actualizacion_estado_legado_y_canonico_no_se_pisan():
    base = estados.normalizar_propiedades("cajanap", {})
    assert base["estado_implantacion"] == "Implantado"

    # Un PUT viejo con texto "Certificado" debe ganar sobre las banderas base.
    cert = estados.aplicar_actualizacion("cajanap", base, {"estado_implantacion": "Certificado"})
    assert cert["implantado"] is True
    assert cert["certificado"] is True
    assert cert["estado_implantacion"] == "Certificado"

    # Un PATCH que solo cambia nombre conserva el estado.
    misma = estados.aplicar_actualizacion("cajanap", cert, {"nombre": "NAP-renombrada"})
    assert misma["certificado"] is True
    assert misma["nombre"] == "NAP-renombrada"

    # Cambiar a no implantado por bandera canónica limpia draft/certificado.
    no_imp = estados.aplicar_actualizacion("cajanap", cert, {"implantado": False})
    assert no_imp["estado_implantacion"] == "No implantado"
    assert no_imp["certificado"] is False

    # En categorías binarias el texto legado nuevo pisa el booleano viejo.
    cable = estados.normalizar_propiedades("cables", {"implantado": True})
    cable_no = estados.aplicar_actualizacion("cables", cable, {"estado_implantacion": "No implantado"})
    assert cable_no["implantado"] is False

    # Poste: cambiar solo licenciamiento conserva usable.
    poste = estados.normalizar_propiedades("poste", {"usable": False})
    poste_lic = estados.aplicar_actualizacion("poste", poste, {"licensing_status": 2})
    assert poste_lic["usable"] is False
    assert poste_lic["licensing_status"] == 2


def test_colores_por_estado():
    tipo = {"colorImp": "#111111", "colorNoImp": "#222222", "colorProj": "#333333"}
    caja = estados.leer_estado("cajanap", {"en_proyecto": True})
    assert estados.color_para_estado("cajanap", caja, tipo, color_tipo="#000000") == "#333333"
    caja_no = estados.leer_estado("cajanap", {"implantado": False})
    assert estados.color_para_estado("cajanap", caja_no, tipo, color_tipo="#000000") == "#222222"
    # El color propio del elemento se respeta en estado implantado, pero no oculta
    # el estado "en proyecto" ni "no implantado".
    caja_imp = estados.leer_estado("cajanap", {})
    assert estados.color_para_estado("cajanap", caja_imp, tipo, color_personalizado="#abcdef") == "#abcdef"
    assert estados.color_para_estado("cajanap", caja, tipo, color_personalizado="#abcdef") == "#333333"

    cable_no = estados.leer_estado("cables", {"implantado": False})
    assert estados.color_para_estado("cables", cable_no, tipo, color_tipo="#000000") == "#222222"
    assert estados.grosor_para_estado("cables", cable_no, {"grosorNoImp": 6.5}) == 6.5


def test_estado_red_cliente():
    assert estados.estado_red_cliente(False, False)["estado_red"] == "no_implantado"
    assert estados.estado_red_cliente(True, False)["estado_red"] == "implantado"
    certificado = estados.estado_red_cliente(False, True)
    assert certificado["estado_red"] == "certificado"
    assert certificado["implantado"] is True


def test_feature_from_elemento_expone_estado_y_color():
    elemento = SimpleNamespace(
        id=10,
        proyecto_id=1,
        categoria="cajanap",
        tipo_id=2,
        lat=7.77,
        lon=-72.22,
        coords_json=None,
        poste_ref_id=None,
        extremo_A_id=None,
        extremo_B_id=None,
        propiedades_instancia={"nombre": "NAP-1", "estado_implantacion": "En Proyecto"},
    )
    tipo = SimpleNamespace(
        id=2,
        nombre_id="NAP 16",
        color_mapa="#2563eb",
        propiedades={"colorImp": "#2563eb", "colorNoImp": "#888888", "colorProj": "#ff00ff"},
    )
    feat = feature_from_elemento(elemento, tipo)
    props = feat["properties"]
    assert props["estado"] == "en_proyecto"
    assert props["estado_label"] == "En proyecto"
    assert props["en_proyecto"] is True
    assert props["implantado"] is False
    assert props["color"] == "#ff00ff"
    assert props["estado_color"] == "#ff00ff"

    cable = SimpleNamespace(
        id=11,
        proyecto_id=1,
        categoria="cables",
        tipo_id=3,
        lat=None,
        lon=None,
        coords_json=[[-72.22, 7.77], [-72.221, 7.771]],
        poste_ref_id=None,
        extremo_A_id=None,
        extremo_B_id=None,
        propiedades_instancia={"implantado": False},
    )
    tipo_cable = SimpleNamespace(
        id=3,
        nombre_id="ADSS 24",
        color_mapa="#059669",
        propiedades={"colorImp": "#059669", "colorNoImp": "#4b5563", "grosorNoImp": 5.5},
    )
    feat_cable = feature_from_elemento(cable, tipo_cable)
    assert feat_cable["properties"]["estado"] == "no_implantado"
    assert feat_cable["properties"]["color"] == "#4b5563"
    assert feat_cable["properties"]["grosor"] == 5.5


def test_halo_de_estado_no_dibuja_circulos_en_postes():
    base = Path(__file__).resolve().parents[3]
    ruta = base / "frontend" / "src" / "lib" / "map" / "mapa.ts"
    assert not (base / "frontend" / "js" / "mapa" / "ftth-mapa.js").exists()
    capas_ruta = base / "frontend" / "src" / "lib" / "map" / "capas.ts"
    src = ruta.read_text(encoding="utf-8")
    capas_src = capas_ruta.read_text(encoding="utf-8")
    cats = (base / "frontend" / "src" / "lib" / "map" / "categorias.ts").read_text(encoding="utf-8")
    assert "'poste', 'postes', 'post', 'pole', 'poles'" in cats
    assert "const CATS_POSTE = catsMapa.poste" in src
    assert "FTTHCapasMapa.asegurarCapasBase(map, srcId)" in src
    bloque = capas_src.split("id: 'ftth-estado-halo-layer'", 1)[1]
    filtro = bloque.split("paint:", 1)[0]
    # El halo excluye la familia completa de postes (misma fuente de filtros).
    assert "filtroFuera(CATS_POSTE)" in filtro
    # El halo se mantiene para cajas/mangas/POP y demás nodos (solo se excluyen
    # ductos, cables y postes).
    assert "['!=', ['get', 'categoria'], 'ducto']" in filtro
    assert "['!=', ['get', 'categoria'], 'cables']" in filtro
