"""
test_cadenas_energia_vectores.py — Pruebas de oráculo de cadenas (P-009) y energía (P-008).

Comprueba que las reglas de cadena y el cálculo de potencia del backend
coinciden con la ejecución real del oráculo HTML v25 en Playwright.
"""
import json
import os
import pytest

from app.domain import reglas
from app.domain.errores import ErrorDominio

DIR_TESTS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUTA_CADENAS = os.path.join(DIR_TESTS, "vectores", "vectores_cadenas.json")
if not os.path.exists(RUTA_CADENAS):
    RUTA_CADENAS = os.path.join(DIR_TESTS, "vectores_cadenas.json")

RUTA_ENERGIA = os.path.join(DIR_TESTS, "vectores", "vectores_energia.json")
if not os.path.exists(RUTA_ENERGIA):
    RUTA_ENERGIA = os.path.join(DIR_TESTS, "vectores_energia.json")


def _cargar_cadenas():
    with open(RUTA_CADENAS, "r", encoding="utf-8") as f:
        return json.load(f).get("casos", [])


def _cargar_energia():
    with open(RUTA_ENERGIA, "r", encoding="utf-8") as f:
        return json.load(f).get("casos", [])


CASOS_CADENAS = _cargar_cadenas()
CASOS_ENERGIA = _cargar_energia()


def test_vectores_cadenas_y_energia_presentes():
    assert len(CASOS_CADENAS) >= 10, f"Se esperaban al menos 10 vectores de cadenas, hay {len(CASOS_CADENAS)}"
    assert len(CASOS_ENERGIA) >= 10, f"Se esperaban al menos 10 vectores de energía, hay {len(CASOS_ENERGIA)}"


@pytest.mark.parametrize("caso", CASOS_CADENAS, ids=[c["id"] for c in CASOS_CADENAS])
def test_vector_cadena(caso):
    ctx = {
        "conexiones": caso["conexiones_previas"],
        "splitters_info": caso.get("splitters_info") or {},
        **caso.get("opciones", {})
    }
    esperado = caso["esperado"]

    if esperado["ok"]:
        res = reglas.validar_conexion(caso["a"], caso["b"], ctx)
        assert res["ok"] is True
    else:
        with pytest.raises(ErrorDominio) as exc_info:
            reglas.validar_conexion(caso["a"], caso["b"], ctx)
        err = exc_info.value
        msg_html = esperado.get("mensaje", "").lower()
        if "lazo" in msg_html:
            assert err.codigo == "sin_lazos"
        elif "origen" in msg_html:
            assert err.codigo == "un_solo_origen"
        elif "mezclar" in msg_html:
            assert err.codigo == "dominios_no_se_mezclan"
        elif "af" in msg_html:
            assert err.codigo == "splitter_af_para_pon"
        elif "out con una entrada in" in msg_html or "splitter in" in msg_html:
            assert err.codigo in ("splitter_out_a_in", "splitter_entrada_in")
        elif "un splitter solo se conecta" in msg_html:
            assert err.codigo == "splitter_conexiones"
        elif "combinación no válida" in msg_html or "combinacion no valida" in msg_html:
            assert err.codigo == "combinacion_valida"
        elif "ya está conectado" in msg_html or "ya esta conectado" in msg_html:
            assert err.codigo in ("puerto_libre", "sin_duplicados")
        elif "rj45" in msg_html:
            assert err.codigo == "rj45_solo_rj45"


@pytest.mark.parametrize("caso", CASOS_ENERGIA, ids=[c["id"] for c in CASOS_ENERGIA])
def test_vector_energia(caso):
    conexiones = caso["conexiones"]
    splitters_info = caso.get("splitters_info") or {}
    perdidas_editadas = caso.get("perdidas_editadas") or {}

    resultado = reglas.calcular_energia(
        conexiones,
        splitters_info=splitters_info,
        perdidas_editadas=perdidas_editadas,
    )

    esperado = caso["esperado"]
    assert len(resultado) == len(esperado), f"Cantidad de tramos calculados distinta: {len(resultado)} vs {len(esperado)}"

    for conn_id_str, esp in esperado.items():
        cid = int(conn_id_str)
        assert cid in resultado, f"Falta conexión #{cid} en resultado de energía"
        obt = resultado[cid]
        assert obt["power"] == pytest.approx(esp["power"], abs=0.05), (
            f"Potencia distinta en #{cid}: esperado={esp['power']}, obtenido={obt['power']}"
        )
        assert obt["state"] == esp["state"], (
            f"Estado potencia distinto en #{cid}: esperado={esp['state']}, obtenido={obt['state']}"
        )
        assert obt["copper"] == esp["copper"]
        if esp["domain"]:
            assert obt["domain"] == esp["domain"]
