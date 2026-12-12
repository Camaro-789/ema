"""Reservas de cable por extremo (backlog OZMap)."""
import pytest

from app.models.ftth_logica import normalizar_cable


def _base(**extra):
    datos = {"estructura": "con_buffer", "looses": 2, "fibras": 24}
    datos.update(extra)
    return datos


def test_reservas_positivas_se_normalizan():
    props = normalizar_cable(_base(reserva_A_m="12.5", reserva_B_m=3))
    assert props["reserva_A_m"] == 12.5
    assert props["reserva_B_m"] == 3.0


def test_reservas_vacias_quedan_en_cero():
    props = normalizar_cable(_base(reserva_A_m="", reserva_B_m=None))
    assert props["reserva_A_m"] == 0.0
    assert props["reserva_B_m"] == 0.0


def test_reserva_negativa_falla():
    with pytest.raises(ValueError, match="negativa"):
        normalizar_cable(_base(reserva_A_m=-2))


def test_reserva_no_numerica_falla():
    with pytest.raises(ValueError, match="número"):
        normalizar_cable(_base(reserva_B_m="dos metros"))


def test_drop_tambien_acepta_reservas():
    props = normalizar_cable({"estructura": "drop", "fibras": 4, "reserva_A_m": 5})
    assert props["estructura"] == "drop"
    assert props["reserva_A_m"] == 5.0
