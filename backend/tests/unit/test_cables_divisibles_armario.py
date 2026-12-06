"""Pruebas unitarias de decision_division_cable (dominio puro) para Cajas NAP (sobre poste) y Armarios."""
from types import SimpleNamespace
from app.domain.topologia_cables import (
    decision_division_cable,
    lado_de_cable,
    lado_guardado,
    ACCION_ASIGNAR,
    ACCION_DIVIDIR,
    LADO_ENTRADA,
    LADO_SALIDA,
    LADO_AMBOS,
)
from app.api.ftth_logica import _decision_division


def test_armario_sin_poste_ref_detecta_cable_que_termina_en_el():
    cable = SimpleNamespace(extremo_A_id=131, extremo_B_id=None)
    ids = [131, 148, 147, 146, 145, 133, 134, 135, 130]
    accion, extremo = decision_division_cable(cable, elem_id=130, poste_id=130, ids_ruta=ids)
    assert accion == ACCION_ASIGNAR
    assert extremo == "B"
    assert _decision_division(cable, 130, 130, ids) == (ACCION_ASIGNAR, "B")
    assert lado_de_cable(accion, extremo) == LADO_ENTRADA


def test_caja_en_poste_detecta_cable_anclado_al_poste_para_asignar_a_la_caja():
    cable = SimpleNamespace(extremo_A_id=131, extremo_B_id=130)
    ids = [131, 148, 130]
    # El extremo A apunta al poste (131), pero aún no a la caja (137)
    accion, extremo = decision_division_cable(cable, elem_id=137, poste_id=131, ids_ruta=ids)
    assert accion == ACCION_ASIGNAR
    assert extremo == "A"
    assert lado_de_cable(accion, extremo) == LADO_SALIDA
    assert lado_guardado({"lado_A": "entrada"}, "A") == LADO_ENTRADA


def test_cable_ya_anclado_a_la_caja_no_se_reofrece():
    cable = SimpleNamespace(extremo_A_id=137, extremo_B_id=130)
    ids = [131, 148, 130]
    assert decision_division_cable(cable, elem_id=137, poste_id=131, ids_ruta=ids) == (None, None)
    assert decision_division_cable(cable, elem_id=130, poste_id=130, ids_ruta=ids) == (None, None)


def test_poste_intermedio_ofrece_dividir():
    cable = SimpleNamespace(extremo_A_id=137, extremo_B_id=130)
    ids = [131, 148, 130]
    assert decision_division_cable(cable, elem_id=999, poste_id=148, ids_ruta=ids) == (ACCION_DIVIDIR, None)
    assert lado_de_cable(ACCION_DIVIDIR, None) == LADO_AMBOS
