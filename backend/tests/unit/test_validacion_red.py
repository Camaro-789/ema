"""Pruebas puras de las reglas de validación de red (sin base de datos)."""
from app.domain.validacion_red import validar_red

DROP = (1, 2, 4, 6, 8)
DIVS = ("1x2", "1x4", "1x8")


def _validar(**kw):
    base = dict(cables=[], fibras=[], dispositivos=[], puertos=[],
                hilos_drop=DROP, divisiones_validas=DIVS)
    base.update(kw)
    return validar_red(**base)


def test_red_sana_no_da_hallazgos():
    assert _validar(
        cables=[{"id": 1, "nombre": "D", "estructura": "drop", "total_hilos": 4}],
        fibras=[{"id": 1, "elemento_id": 1, "hilo_global_no": 1, "extremos": ["A", "B"]}],
        dispositivos=[{"id": 1, "tipo": "splitter", "division": "1x8"}],
        puertos=[{"dispositivo_id": 1, "direccion": "OUT", "puerto_no": n} for n in (1, 2)],
    ) == []


def test_drop_con_hilos_invalidos():
    r = _validar(cables=[{"id": 1, "nombre": "D", "estructura": "drop", "total_hilos": 7}])
    assert [h["regla"] for h in r] == ["drop_hilos_invalidos"]


def test_hilo_sin_extremo():
    r = _validar(fibras=[{"id": 1, "elemento_id": 1, "hilo_global_no": 3, "extremos": ["A"]}])
    assert r[0]["regla"] == "hilo_sin_extremo" and "B" in r[0]["mensaje"]


def test_splitter_division_invalida():
    r = _validar(dispositivos=[{"id": 1, "tipo": "splitter", "division": "1x3"}])
    assert r[0]["regla"] == "splitter_division_invalida"


def test_puerto_duplicado():
    p = {"dispositivo_id": 1, "direccion": "IN", "puerto_no": 1}
    assert _validar(puertos=[p, dict(p)])[0]["regla"] == "puerto_duplicado"
