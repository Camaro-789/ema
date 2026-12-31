"""Panel derecho de capas/carpetas: orden, movimiento y contrato del panel React.

Cubre el backend de carpetas (mover a raíz, evitar ciclos, orden de carpetas y
orden/inserción de elementos) y las guardias estáticas de la isla React que
reemplaza visualmente al panel legacy.
"""
from __future__ import annotations

import asyncio
import uuid
from pathlib import Path

import httpx

from app.main import app

RAIZ = Path(__file__).resolve().parents[3]


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)

    return asyncio.run(_hacer())


def _carpeta(nombre: str, padre: int | None = None) -> dict:
    res = peticion("POST", "/api/carpetas", json={
        "proyecto_id": 1,
        "nombre": nombre,
        "carpeta_padre_id": padre,
    })
    assert res.status_code == 200, res.text
    return res.json()


def _arbol() -> list[dict]:
    res = peticion("GET", "/api/carpetas?proyecto_id=1")
    assert res.status_code == 200, res.text
    return res.json()


def _buscar_carpeta(carpetas: list[dict], carpeta_id: int) -> dict | None:
    for carpeta in carpetas:
        if carpeta["id"] == carpeta_id:
            return carpeta
        encontrada = _buscar_carpeta(carpeta.get("subcarpetas") or [], carpeta_id)
        if encontrada:
            return encontrada
    return None


def _tipo_poste(sufijo: str) -> int:
    res = peticion("POST", "/api/tipos/", json={
        "proyecto_id": 1,
        "categoria": "poste",
        "nombre_id": f"POSTE PANEL {sufijo}",
        "color_mapa": "#888888",
        "propiedades": {},
    })
    assert res.status_code == 200, res.text
    return int(res.json()["id"])


def _elemento(tipo_id: int, sufijo: str, indice: int) -> int:
    res = peticion("POST", "/api/elementos/", json={
        "proyecto_id": 1,
        "tipo_id": tipo_id,
        "categoria": "poste",
        "lat": 7.77 + indice * 0.0001,
        "lon": -72.22,
        "propiedades_instancia": {"nombre": f"Poste panel {sufijo} {indice}"},
    })
    assert res.status_code == 200, res.text
    return int(res.json()["properties"]["id"])


def test_carpetas_orden_mover_a_raiz_y_evitar_ciclos():
    sufijo = uuid.uuid4().hex[:8]
    a = _carpeta(f"A-{sufijo}")
    b = _carpeta(f"B-{sufijo}")
    c = _carpeta(f"C-{sufijo}")
    try:
        # Reordenar hermanas raíz (C, A, B).
        res = peticion("PUT", "/api/carpetas/reordenar", json={
            "proyecto_id": 1,
            "carpetas": [
                {"id": c["id"], "carpeta_padre_id": None, "orden": 0},
                {"id": a["id"], "carpeta_padre_id": None, "orden": 1},
                {"id": b["id"], "carpeta_padre_id": None, "orden": 2},
            ],
        })
        assert res.status_code == 200, res.text
        ids_raiz = [item["id"] for item in _arbol()]
        assert ids_raiz.index(c["id"]) < ids_raiz.index(a["id"]) < ids_raiz.index(b["id"])

        # Anidar A dentro de C y luego devolverla a la raíz con null explícito
        # (antes el backend ignoraba carpeta_padre_id: null).
        res = peticion("PUT", f"/api/carpetas/{a['id']}", json={"carpeta_padre_id": c["id"]})
        assert res.status_code == 200, res.text
        res = peticion("PUT", f"/api/carpetas/{a['id']}", json={"carpeta_padre_id": None})
        assert res.status_code == 200, res.text
        assert res.json()["carpeta_padre_id"] is None
        assert a["id"] in [item["id"] for item in _arbol()]

        # Ciclo directo e indirecto rechazados.
        peticion("PUT", f"/api/carpetas/{a['id']}", json={"carpeta_padre_id": b["id"]})
        res = peticion("PUT", f"/api/carpetas/{b['id']}", json={"carpeta_padre_id": a["id"]})
        assert res.status_code == 400, res.text
        assert peticion("PUT", f"/api/carpetas/{c['id']}", json={
            "carpeta_padre_id": c["id"]
        }).status_code == 400
    finally:
        for carpeta in (a, b, c):
            peticion("DELETE", f"/api/carpetas/{carpeta['id']}")


def test_elementos_mover_insertar_reordenar_y_sacar_de_carpeta():
    sufijo = uuid.uuid4().hex[:8]
    tipo_id = _tipo_poste(sufijo)
    e1 = _elemento(tipo_id, sufijo, 1)
    e2 = _elemento(tipo_id, sufijo, 2)
    e3 = _elemento(tipo_id, sufijo, 3)
    carpeta = _carpeta(f"Elementos-{sufijo}")
    try:
        res = peticion("PUT", "/api/carpetas/elementos/mover-lote", json={
            "proyecto_id": 1,
            "carpeta_destino_id": carpeta["id"],
            "indice": 0,
            "elementos": [
                {"elemento_tipo": "poste", "elemento_id": e1},
                {"elemento_tipo": "poste", "elemento_id": e2},
                {"elemento_tipo": "poste", "elemento_id": e3},
            ],
        })
        assert res.status_code == 200, res.text
        guardada = _buscar_carpeta(_arbol(), carpeta["id"])
        assert [e["elemento_id"] for e in guardada["elementos"]] == [e1, e2, e3]
        assert [e["orden"] for e in guardada["elementos"]] == [0, 1, 2]

        res = peticion("PUT", f"/api/carpetas/{carpeta['id']}/elementos/orden", json={
            "proyecto_id": 1,
            "elementos": [e3, e1, e2],
        })
        assert res.status_code == 200, res.text
        guardada = _buscar_carpeta(_arbol(), carpeta["id"])
        assert [e["elemento_id"] for e in guardada["elementos"]] == [e3, e1, e2]

        # Reordenar arrastrando e2 al inicio de la misma carpeta.
        res = peticion("PUT", "/api/carpetas/elementos/mover-lote", json={
            "proyecto_id": 1,
            "carpeta_destino_id": carpeta["id"],
            "indice": 0,
            "elementos": [{"elemento_tipo": "poste", "elemento_id": e2}],
        })
        assert res.status_code == 200, res.text
        guardada = _buscar_carpeta(_arbol(), carpeta["id"])
        assert [e["elemento_id"] for e in guardada["elementos"]] == [e2, e3, e1]

        # Sacar de la carpeta (destino null).
        res = peticion("PUT", "/api/carpetas/elementos/mover-lote", json={
            "proyecto_id": 1,
            "carpeta_destino_id": None,
            "elementos": [{"elemento_tipo": "poste", "elemento_id": e1}],
        })
        assert res.status_code == 200, res.text
        guardada = _buscar_carpeta(_arbol(), carpeta["id"])
        assert [e["elemento_id"] for e in guardada["elementos"]] == [e2, e3]
    finally:
        peticion("DELETE", f"/api/carpetas/{carpeta['id']}")
        for elem_id in (e1, e2, e3):
            peticion("DELETE", f"/api/elementos/{elem_id}")
        peticion("DELETE", f"/api/tipos/{tipo_id}")


def test_isla_panel_capas_contrato_google_earth():
    isla = (RAIZ / "frontend" / "src" / "islands" / "LayersIsland.tsx").read_text(encoding="utf-8")
    entry = (RAIZ / "frontend" / "src" / "islands-entry.tsx").read_text(encoding="utf-8")
    index = (RAIZ / "frontend" / "index.html").read_text(encoding="utf-8")
    css = (RAIZ / "frontend" / "public" / "css" / "style.css").read_text(encoding="utf-8")

    # Catálogo completo de "Tipos de objetos", no sólo los tipos presentes.
    assert "getCategorias" in isla
    assert "Tipos de objetos" in isla
    assert "categoryOptions" in isla
    # El plegado de carpetas no depende del candado ni de una condición fija por profundidad.
    assert "depth === 0 && folder.elementos.length > 0" not in isla
    assert 'data-action="folder-toggle"' in isla
    # Mover/reordenar carpetas y elementos (incluida la raíz y entre carpetas).
    assert "/api/carpetas/reordenar" in isla
    assert "/api/carpetas/elementos/mover-lote" in isla
    assert "application/x-ftth-folder" in isla
    assert "application/x-ftth-elements" in isla
    assert "carpeta_padre_id: targetFolderId || null" not in isla
    # Botón de cabecera para plegar/desplegar todo el panel derecho.
    assert 'data-action="layers-panel-collapse"' in isla
    assert 'data-action="layers-panel-expand"' in isla
    assert "layers-island-host" in isla
    assert "#folders-panel.layers-island-host" in css
    # Contrato de apertura/cierre con el resto del host legacy: el puente vive
    # en islands-entry.tsx y delega en la isla React; el módulo DOM legacy ya no existe.
    assert not (RAIZ / "frontend" / "js" / "ftth-carpetas.js").exists()
    assert "js/ftth-carpetas.js" not in index
    bridge = (RAIZ / "frontend" / "src" / "lib" / "layers" / "layersBridge.ts").read_text(encoding="utf-8")
    adapters = (RAIZ / "frontend" / "src" / "lib" / "legacy" / "adapters.ts").read_text(encoding="utf-8")
    assert "registerLayersApi" in isla
    assert "getPayload" in bridge and "loadCarpetas" in bridge and "applyMapFilter" in bridge
    assert "togglePanel" in bridge
    assert "document.createElement" not in bridge
    assert "FTTHCarpetas" in adapters and "FTTHCarpetas" not in entry
    assert "filterBaseCablesRayado" in isla
