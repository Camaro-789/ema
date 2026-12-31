"""Guardias del catálogo híbrido: presets OLT/ODF/Cable/Splitter/Switch."""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]
CATALOGO = RAIZ / "frontend" / "src" / "lib" / "catalogo" / "tipos.ts"
ISLA = RAIZ / "frontend" / "src" / "islands" / "TiposCatalogIsland.tsx"


def _texto_catalogo() -> str:
    return CATALOGO.read_text(encoding="utf-8")


def test_presets_olt_incluyen_fabricantes_y_modularidad():
    texto = _texto_catalogo()
    for clave in ("cdata_fd6000_4g", "cdata_fd6000_8g", "cdata_fd6000_16g",
                  "zte_c600", "huawei_ma5800_x7", "zte_c300", "vsol_1600g2b"):
        assert clave in texto, f"Falta el preset OLT {clave}"


def test_presets_odf_incluyen_12_48_144():
    texto = _texto_catalogo()
    for clave in ("odf_12_1u", "odf_48_2u", "odf_144_4u", "odf_48x8_2u"):
        assert clave in texto, f"Falta el preset ODF {clave}"


def test_presets_cable_cubren_drop_y_troncal():
    texto = _texto_catalogo()
    assert "const PRESETS_CABLE" in texto
    for clave in ("drop_1h", "drop_8h", "asu_12h", "adss_48h", "adss_144h"):
        assert clave in texto, f"Falta el preset de cable {clave}"


def test_presets_splitter_y_switch():
    texto = _texto_catalogo()
    assert "const PRESETS_SPLITTER" in texto
    assert "const PRESETS_SWITCH" in texto
    # Los ids se generan por plantilla para no repetir seis/ cuatro bloques.
    assert "spl_1x${n}" in texto
    assert "[2, 4, 8, 16, 32, 64]" in texto
    assert "sw_${n}" in texto
    assert "[8, 16, 24, 48]" in texto
    # La isla debe consumir los presets y exportarlos en el puente.
    for nombre in ("PRESETS_CABLE", "PRESETS_SPLITTER", "PRESETS_SWITCH"):
        assert nombre in texto, f"{nombre} no se exporta desde lib/catalogo/tipos.ts"


def test_tabla_atenuacion_splitter_coincide_con_backend():
    """La isla no puede mantener una tabla de pérdidas distinta al backend."""
    from app.api.ftth_logica import ATENUACION_SPLITTER

    texto = _texto_catalogo()
    bloque = re.search(
        r"NOMINAL_SPLITTER\s*=\s*Object\.freeze\(\{(.*?)\}\);",
        texto,
        re.S,
    )
    assert bloque, "No se encontró NOMINAL_SPLITTER en lib/catalogo/tipos.ts"
    cuerpo = bloque.group(1)
    for division, perdida in ATENUACION_SPLITTER.items():
        assert f"'{division}': {perdida}" in cuerpo, (
            f"{division} debe valer {perdida} dB igual que el backend"
        )

    # La isla tampoco puede mostrar etiquetas con pérdidas viejas.
    isla = ISLA.read_text(encoding="utf-8")
    for division, perdida in ATENUACION_SPLITTER.items():
        if not division.startswith("1x"):
            continue
        assert f'"{division}", label: "{division} ({perdida} dB)"' in isla, (
            f"La etiqueta de {division} en la isla debe mostrar {perdida} dB"
        )


def test_isla_tipos_soporta_presets_y_slots():
    texto = ISLA.read_text(encoding="utf-8")
    assert "presetsDisponibles" in texto
    assert "aplicarPreset" in texto
    assert "slots_detalle" in texto
    assert "actualizarSlot" in texto
    # Las cinco categorías con preset deben estar cableadas.
    for categoria in ('olt:', 'odf:', 'cables:', 'splitter:', 'switches:'):
        assert categoria in texto, f"La isla no cablea presets para {categoria.rstrip(':')}"
    for marcador in ("preset_olt", "preset_odf", "preset_cable",
                     "preset_splitter", "preset_switch"):
        assert marcador in texto, f"Falta guardar {marcador} al elegir preset"


def test_odf_total_lo_calcula_el_backend():
    """Aunque el payload traiga un total incoherente, manda bandejas × por."""
    from app.api.ftth_tipos import _normalizar_odf

    props = _normalizar_odf({"bandejas": 6, "puertos_bandeja": 8, "puertos": 999})
    assert props["bandejas"] == 6
    assert props["puertos_bandeja"] == 8
    assert props["puertos"] == 48

    # Tipo viejo sin bandejas: conserva el total y lo reparte.
    viejo = _normalizar_odf({"puertos": 24})
    assert viejo["puertos"] == 24
    assert viejo["bandejas"] * viejo["puertos_bandeja"] == 24
