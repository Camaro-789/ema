import asyncio
import httpx
from app.main import app

def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())

def test_etiquetas_crud_con_grupos():
    # 1. Listar todas
    res = peticion("GET", "/api/etiquetas")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, list)
    assert len(data) >= 20

    # 2. Filtrar por grupo
    res_cables = peticion("GET", "/api/etiquetas?grupo=cables")
    assert res_cables.status_code == 200
    assert all(e["grupo"] in ("cables", "general") for e in res_cables.json())

    res_splitters = peticion("GET", "/api/etiquetas?grupo=splitters")
    assert res_splitters.status_code == 200
    assert all(e["grupo"] in ("splitters", "general") for e in res_splitters.json())

    # 3. Crear etiqueta de splitter
    res_crear = peticion("POST", "/api/etiquetas", json={
        "nombre": "SPLITTER_TEST_TAG",
        "color": "#ef4444",
        "grupo": "splitters",
        "proyecto_id": 1
    })
    assert res_crear.status_code == 200
    creada = res_crear.json()
    assert creada["nombre"] == "SPLITTER_TEST_TAG"
    assert creada["grupo"] == "splitters"
    tag_id = creada["id"]

    # 4. Modificar etiqueta
    res_patch = peticion("PATCH", f"/api/etiquetas/{tag_id}", json={
        "color": "#10b981"
    })
    assert res_patch.status_code == 200
    assert res_patch.json()["color"] == "#10b981"

    # 5. Eliminar etiqueta de prueba
    res_del = peticion("DELETE", f"/api/etiquetas/{tag_id}")
    assert res_del.status_code == 200
    assert res_del.json()["status"] == "ok"

def test_etiquetas_grupos_ozmap_adicionales():
    # Probar que grupos como 'postes', 'cajas', 'armarios', 'ductos' funcionan perfectamente
    for grp in ["postes", "cajas", "armarios", "ductos"]:
        res_crear = peticion("POST", "/api/etiquetas", json={
            "nombre": f"TAG_PRUEBA_{grp.upper()}",
            "color": "#0284c7",
            "grupo": grp,
            "proyecto_id": 1
        })
        assert res_crear.status_code == 200
        tag = res_crear.json()
        assert tag["grupo"] == grp
        tag_id = tag["id"]

        # Filtrar por grupo
        res_filtrado = peticion("GET", f"/api/etiquetas?grupo={grp}")
        assert res_filtrado.status_code == 200
        nombres = [e["nombre"] for e in res_filtrado.json()]
        assert f"TAG_PRUEBA_{grp.upper()}" in nombres

        # Limpiar
        res_del = peticion("DELETE", f"/api/etiquetas/{tag_id}")
        assert res_del.status_code == 200

