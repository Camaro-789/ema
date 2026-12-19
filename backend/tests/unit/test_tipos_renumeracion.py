"""Cambio de plantilla dentro de la misma rama y renumeración por tipo.

- Cada plantilla tiene su propia secuencia visible (Poste 8 m ≠ Poste 12 m).
- Al cambiar un elemento a otra plantilla de la misma rama, toma el siguiente
  número de la nueva plantilla.
- Cambiar a una plantilla de otra rama/proyecto se rechaza.
"""
import asyncio
import uuid

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)

    return asyncio.run(_hacer())


def _tipo(categoria: str, sufijo: str) -> int:
    res = peticion("POST", "/api/tipos/", json={
        "proyecto_id": 1,
        "categoria": categoria,
        "nombre_id": f"TEST {categoria} {sufijo}",
        "color_mapa": "#123456",
        "propiedades": {},
    })
    assert res.status_code == 200, res.text
    return int(res.json()["id"])


def _elemento(tipo_id: int, categoria: str, nombre: str) -> int:
    res = peticion("POST", "/api/elementos/", json={
        "proyecto_id": 1,
        "tipo_id": tipo_id,
        "categoria": categoria,
        "lat": 7.7701,
        "lon": -72.2201,
        "propiedades_instancia": {"nombre": nombre},
    })
    assert res.status_code == 200, res.text
    return int(res.json()["properties"]["id"])


def test_cambio_de_tipo_en_misma_rama_renumera_por_plantilla():
    sufijo = uuid.uuid4().hex[:6]
    tipos_creados: list[int] = []
    elementos_creados: list[int] = []
    try:
        tipo_a = _tipo("poste", f"A {sufijo}")
        tipo_b = _tipo("poste", f"B {sufijo}")
        tipo_pole = _tipo("pole", f"P {sufijo}")
        tipos_creados.extend([tipo_a, tipo_b, tipo_pole])

        # La rama de postes expone todas sus plantillas compatibles.
        rama = peticion("GET", "/api/tipos/poste?proyecto_id=1")
        assert rama.status_code == 200
        por_id = {t["id"]: t["nombre_id"] for t in rama.json()}
        assert {tipo_a, tipo_b, tipo_pole}.issubset(por_id)
        nom_a, nom_b = por_id[tipo_a], por_id[tipo_b]

        e1 = _elemento(tipo_a, "poste", f"{nom_a} #1")
        e2 = _elemento(tipo_a, "poste", f"{nom_a} #2")
        e3 = _elemento(tipo_b, "poste", f"{nom_b} #1")
        elementos_creados.extend([e1, e2, e3])

        # Secuencias independientes por plantilla: A=1,2 y B=1.
        p1 = peticion("GET", f"/api/elementos/{e1}").json()["properties"]
        p2 = peticion("GET", f"/api/elementos/{e2}").json()["properties"]
        p3 = peticion("GET", f"/api/elementos/{e3}").json()["properties"]
        assert (p1["numero"], p2["numero"], p3["numero"]) == (1, 2, 1)

        # e1 (A #1) pasa a la plantilla B: la siguiente de B es #2.
        cambio = peticion("PUT", f"/api/elementos/{e1}", json={
            "tipo_id": tipo_b,
            "propiedades_instancia": {"nombre": f"{nom_a} #1"},
        })
        assert cambio.status_code == 200, cambio.text
        data = cambio.json()
        assert data["tipo_id"] == tipo_b
        assert data["numero"] == 2
        feat = data["feature"]["properties"]
        assert feat["tipo_id"] == tipo_b
        assert feat["tipo_nombre"] == nom_b
        assert feat["numero"] == 2
        assert feat["propiedades_instancia"]["numero"] == 2
        # El nombre automático de la plantilla anterior se actualiza.
        assert feat["propiedades_instancia"]["nombre"] == f"{nom_b} #2"

        # e2 sigue en A #2 y una nueva creación en B toma #3.
        p2b = peticion("GET", f"/api/elementos/{e2}").json()["properties"]
        assert p2b["tipo_id"] == tipo_a and p2b["numero"] == 2
        e4 = _elemento(tipo_b, "poste", f"Auto B {sufijo} #3")
        elementos_creados.append(e4)
        p4 = peticion("GET", f"/api/elementos/{e4}").json()["properties"]
        assert p4["numero"] == 3

        # Cambio a plantilla de la misma rama con alias (pole): siguiente de P = #1.
        cambio_pole = peticion("PUT", f"/api/elementos/{e2}", json={"tipo_id": tipo_pole})
        assert cambio_pole.status_code == 200, cambio_pole.text
        assert cambio_pole.json()["numero"] == 1
        assert cambio_pole.json()["feature"]["properties"]["tipo_id"] == tipo_pole

        # Cambio a otra rama: rechazado y sin tocar tipo/número.
        tipo_armario = peticion("GET", "/api/tipos/armario?proyecto_id=1").json()[0]["id"]
        malo = peticion("PUT", f"/api/elementos/{e3}", json={"tipo_id": tipo_armario})
        assert malo.status_code == 400, malo.text
        assert "rama" in malo.json()["detail"].lower()
        p3b = peticion("GET", f"/api/elementos/{e3}").json()["properties"]
        assert p3b["tipo_id"] == tipo_b and p3b["numero"] == 1
    finally:
        for elem_id in elementos_creados:
            peticion("DELETE", f"/api/elementos/{elem_id}")
        for tipo_id in tipos_creados:
            peticion("DELETE", f"/api/tipos/{tipo_id}")


def test_plantilla_eliminada_y_recreada_no_hereda_secuencia():
    """En SQLite un tipo nuevo puede reutilizar el id del eliminado; su
    secuencia debe empezar de cero (el borrado limpia ftth_secuencias)."""
    sufijo1 = uuid.uuid4().hex[:6]
    sufijo2 = uuid.uuid4().hex[:6]
    tipos: list[int] = []
    elementos: list[int] = []
    try:
        t1 = _tipo("poste", f"REC {sufijo1}")
        tipos.append(t1)
        e1 = _elemento(t1, "poste", f"Rec {sufijo1} #1")
        elementos.append(e1)
        assert peticion("GET", f"/api/elementos/{e1}").json()["properties"]["numero"] == 1
        peticion("DELETE", f"/api/elementos/{e1}")
        elementos.remove(e1)
        assert peticion("DELETE", f"/api/tipos/{t1}").status_code == 200
        tipos.remove(t1)

        t2 = _tipo("poste", f"REC {sufijo2}")
        tipos.append(t2)
        e2 = _elemento(t2, "poste", f"Rec {sufijo2} #1")
        elementos.append(e2)
        assert peticion("GET", f"/api/elementos/{e2}").json()["properties"]["numero"] == 1
    finally:
        for elem_id in elementos:
            peticion("DELETE", f"/api/elementos/{elem_id}")
        for tipo_id in tipos:
            peticion("DELETE", f"/api/tipos/{tipo_id}")


def test_creacion_rechaza_plantilla_de_otra_rama():
    tipo_armario = peticion("GET", "/api/tipos/armario?proyecto_id=1").json()[0]["id"]
    res = peticion("POST", "/api/elementos/", json={
        "proyecto_id": 1,
        "tipo_id": tipo_armario,
        "categoria": "poste",
        "lat": 7.7701,
        "lon": -72.2201,
        "propiedades_instancia": {"nombre": "POSTE CON TIPO ARMARIO"},
    })
    assert res.status_code == 400, res.text
    assert "rama" in res.json()["detail"].lower()
