"""Guardias del catálogo híbrido: presets OLT/ODF y editor de slots."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[3]


def test_presets_olt_incluyen_fabricantes_y_modularidad():
    texto = (RAIZ / "frontend" / "js" / "catalogo" / "ftth-tipos.js").read_text(encoding="utf-8")
    for clave in ("cdata_fd6000_4g", "cdata_fd6000_8g", "cdata_fd6000_16g",
                  "zte_c600", "huawei_ma5800_x7", "zte_c300", "vsol_1600g2b"):
        assert clave in texto, f"Falta el preset OLT {clave}"


def test_presets_odf_incluyen_12_48_144():
    texto = (RAIZ / "frontend" / "js" / "catalogo" / "ftth-tipos.js").read_text(encoding="utf-8")
    for clave in ("odf_12_1u", "odf_48_2u", "odf_144_4u", "odf_48x8_2u"):
        assert clave in texto, f"Falta el preset ODF {clave}"


def test_isla_tipos_soporta_presets_y_slots():
    texto = (RAIZ / "ui" / "src" / "islands" / "TiposCatalogIsland.tsx").read_text(encoding="utf-8")
    assert "presetsDisponibles" in texto
    assert "aplicarPreset" in texto
    assert "slots_detalle" in texto
    assert "actualizarSlot" in texto
