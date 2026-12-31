"""Regresión: color / etiquetas / rayado de un cable al editar sus propiedades.

Cubre el error reportado: al cambiar el color de un cable (inspector de fibra o
ventana "Modificar"), algunos cables se pintaban punteados y con el color de
estado. Causa: los cables creados por el trazado no guardan `implantado` dentro
de `propiedades_instancia`; el inspector leía sólo la instancia, dejaba el check
en "No implantado" y al guardar el color enviaba `implantado: false`.

Estas pruebas garantizan:
  1. Un cable sin `implantado` en la instancia sigue siendo "Implantado".
  2. Mandar sólo `color`, sólo `etiquetas` o `rayado` NO cambia el estado.
  3. El cable toma SIEMPRE su color propio si existe (también en
     `no_implantado`); sin color propio usa el color del estado (`colorNoImp`).
  4. La estructura (sólido/rayado) la decide la propiedad `rayado`, no el
     estado: el mapa pinta los cables "rayado" en su propia capa punteada y los
     excluye de la capa sólida (contrato de `ftth-capas.js`,
     `ftth-carpetas.js`, `ftth-mapa.js` y `ftth-tiles.js`).
  5. Los dos inspectores (isla React y legacy) leen `implantado` del FEATURE.
"""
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


def _tipo_cable(sufijo: str) -> int:
    res = peticion("POST", "/api/tipos/", json={
        "proyecto_id": 1,
        "categoria": "cables",
        "nombre_id": f"CABLE COLOR {sufijo}",
        "color_mapa": "#0ea5e9",
        "propiedades": {
            "fibras": 4,
            "looses": 1,
            "estructura": "drop",
            "colorImp": "#0ea5e9",
            "colorNoImp": "#4b5563",
            "grosorImp": 3.5,
            "grosorNoImp": 4.5,
        },
    })
    assert res.status_code == 200, res.text
    return int(res.json()["id"])


def _cable(tipo_id: int, instancia: dict) -> int:
    res = peticion("POST", "/api/elementos/", json={
        "proyecto_id": 1,
        "tipo_id": tipo_id,
        "categoria": "cables",
        "coords_json": [[-72.22, 7.77], [-72.221, 7.771], [-72.222, 7.772]],
        "propiedades_instancia": instancia,
    })
    assert res.status_code == 200, res.text
    return int(res.json()["properties"]["id"])


def _feature(cable_id: int) -> dict:
    res = peticion("GET", f"/api/elementos/{cable_id}")
    assert res.status_code == 200, res.text
    return res.json()["properties"]


def _put(cable_id: int, instancia: dict) -> dict:
    res = peticion("PUT", f"/api/elementos/{cable_id}", json={"propiedades_instancia": instancia})
    assert res.status_code == 200, res.text
    return res.json()["feature"]["properties"]


def _quitar_bandera_implantado_de_instancia(cable_id: int) -> None:
    """Simula un cable legado: `propiedades_instancia` sin la bandera `implantado`.

    Es el estado que dejaban los cables creados antes de que existiera
    `estados.normalizar_propiedades`: el feature lo da por implantado, pero la
    instancia no traía la bandera.
    """
    from app.database import SessionLocal
    from app.models import ftth_models

    with SessionLocal() as db:
        el = db.get(ftth_models.FtthElemento, cable_id)
        assert el is not None
        instancia = dict(el.propiedades_instancia or {})
        instancia.pop("implantado", None)
        el.propiedades_instancia = instancia
        db.commit()


def test_cable_legado_sin_implantado_en_instancia_sigue_implantado():
    sufijo = uuid.uuid4().hex[:6]
    tipo = _tipo_cable(sufijo)
    cable = _cable(tipo, {"nombre": "Cable trazado", "reserva_m": 10})
    _quitar_bandera_implantado_de_instancia(cable)

    feat = _feature(cable)
    assert feat["implantado"] is True
    assert feat["estado"] == "implantado"
    assert feat["color"] == "#0ea5e9"
    assert feat["grosor"] == 3.5

    # 1) Ventana "Modificar" → Color: sólo manda `color`, no toca el estado.
    feat_color = _put(cable, {"color": "#22c55e"})
    assert feat_color["implantado"] is True
    assert feat_color["estado"] == "implantado"
    assert feat_color["color"] == "#22c55e"
    assert feat_color["rayado"] is False

    # 2) Inspector de fibra corregido: manda `implantado` leído del FEATURE.
    _quitar_bandera_implantado_de_instancia(cable)
    feat_legado = _feature(cable)
    feat_inspector = _put(cable, {"color": "#123456", "implantado": feat_legado["implantado"]})
    assert feat_inspector["implantado"] is True
    assert feat_inspector["color"] == "#123456"


def test_cambiar_solo_el_color_conserva_estado_y_pinta_el_color_elegido():
    sufijo = uuid.uuid4().hex[:6]
    tipo = _tipo_cable(sufijo)
    cable = _cable(tipo, {"nombre": "Cable color"})
    feat = _put(cable, {"color": "#ff3300"})
    assert feat["implantado"] is True
    assert feat["estado"] == "implantado"
    assert feat["color"] == "#ff3300"
    assert feat["rayado"] is False
    assert feat["propiedades_instancia"]["color"] == "#ff3300"
    # Misma condición que usan las capas del mapa para el cable sólido:
    assert feat["implantado"] is not False and feat["rayado"] is not True

def test_rayado_se_guarda_sin_tocar_estado_ni_color():
    sufijo = uuid.uuid4().hex[:6]
    tipo = _tipo_cable(sufijo)
    cable = _cable(tipo, {"nombre": "Cable rayado"})
    feat = _put(cable, {"color": "#00aa55", "rayado": True, "estilo_linea": "rayado"})
    assert feat["rayado"] is True
    assert feat["implantado"] is True
    assert feat["estado"] == "implantado"
    assert feat["color"] == "#00aa55"
    # Al volver a sólido, sigue implantado y con su color propio.
    feat2 = _put(cable, {"rayado": False, "estilo_linea": "solido"})
    assert feat2["rayado"] is False
    assert feat2["implantado"] is True
    assert feat2["color"] == "#00aa55"


def test_etiquetas_ida_y_vuelta_conservan_estado():
    sufijo = uuid.uuid4().hex[:6]
    tipo = _tipo_cable(sufijo)
    cable = _cable(tipo, {"nombre": "Cable etiquetas"})
    feat = _put(cable, {
        "etiquetas": ["Troncal", "Nueva"],
        "etiquetas_colores": {"Troncal": "#8b5cf6"},
        "etiqueta": "Troncal",
    })
    assert feat["implantado"] is True
    assert set(feat["etiquetas"]) == {"Troncal", "Nueva"}
    assert feat["etiqueta"] == "Troncal"
    assert feat["etiquetas_colores"]["Troncal"] == "#8b5cf6"
    assert feat["etiquetas_colores"].get("Nueva")  # el backend completa el color faltante

    feat2 = _put(cable, {"etiquetas": [], "etiquetas_colores": {}, "etiqueta": ""})
    assert feat2["implantado"] is True
    assert feat2["etiquetas"] == []
    assert not feat2.get("etiqueta")


def test_cable_no_implantado_conserva_su_color_propio():
    """El color de las propiedades manda aunque el cable sea "No implantado"."""
    sufijo = uuid.uuid4().hex[:6]
    tipo = _tipo_cable(sufijo)
    cable = _cable(tipo, {"nombre": "Cable amarillo", "implantado": True})
    feat = _put(cable, {"implantado": False, "color": "#f59e0b"})
    assert feat["implantado"] is False
    assert feat["estado"] == "no_implantado"
    # Propiedades → color amarillo; el estado no lo pisa.
    assert feat["color"] == "#f59e0b"
    # El grosor del estado se sigue usando si la plantilla lo define (4.5).
    assert feat["grosor"] == 4.5
    # Estructura: sólido (rayado False), la decide la propiedad, no el estado.
    assert feat["rayado"] is False
    # Al devolverlo a implantado conserva el color propio.
    feat2 = _put(cable, {"implantado": True})
    assert feat2["implantado"] is True
    assert feat2["color"] == "#f59e0b"


def test_cable_no_implantado_sin_color_propio_usa_color_de_estado():
    sufijo = uuid.uuid4().hex[:6]
    tipo = _tipo_cable(sufijo)
    cable = _cable(tipo, {"nombre": "Cable gris"})
    feat = _put(cable, {"implantado": False})
    assert feat["estado"] == "no_implantado"
    # Sin color propio, se mantiene el color de estado definido por la plantilla.
    assert feat["color"] == "#4b5563"
    assert feat["rayado"] is False


def test_grosor_no_implantado_hereda_el_grosor_normal_de_la_plantilla():
    """Plantilla con sólo `grosorImp`: el cable No implantado no adelgaza solo."""
    sufijo = uuid.uuid4().hex[:6]
    res = peticion("POST", "/api/tipos/", json={
        "proyecto_id": 1,
        "categoria": "cables",
        "nombre_id": f"CABLE GROSOR {sufijo}",
        "color_mapa": "#0ea5e9",
        "propiedades": {"fibras": 4, "looses": 1, "grosorImp": 5.5},
    })
    assert res.status_code == 200, res.text
    tipo = int(res.json()["id"])
    cable = _cable(tipo, {"nombre": "Cable grosor"})
    assert _feature(cable)["grosor"] == 5.5
    feat = _put(cable, {"implantado": False})
    assert feat["estado"] == "no_implantado"
    assert feat["grosor"] == 5.5



def test_inspectores_leen_implantado_del_feature():
    isla = (RAIZ / "frontend" / "src" / "islands" / "FiberInspectorIsland.tsx").read_text(encoding="utf-8")
    assert "setImplantado(instProps.implantado === true)" not in isla
    assert 'typeof props.implantado === "boolean"' in isla
    assert not (RAIZ / "frontend" / "js" / "diagrama" / "ftth-fibra-inspector.js").exists()


def test_mapa_pinta_cables_rayados_en_su_propia_capa():
    capas = (RAIZ / "frontend" / "src" / "lib" / "map" / "capas.ts").read_text(encoding="utf-8")
    assert not (RAIZ / "frontend" / "js" / "mapa" / "ftth-capas.js").exists()
    assert "id: 'ftth-cables-rayado-layer'" in capas
    bloque_rayado = capas.split("id: 'ftth-cables-rayado-layer'", 1)[1].split("});", 1)[0]
    assert "'line-dasharray': [3, 2]" in bloque_rayado
    assert "['==', ['get', 'rayado'], true]" in bloque_rayado
    assert "['coalesce', ['get', 'color']" in bloque_rayado
    bloque_solido = capas.split("id: 'ftth-cables-layer'", 1)[1].split("// 1b-bis", 1)[0]
    assert "['!=', ['get', 'rayado'], true]" in bloque_solido
    # La estructura (sólido/rayado) sale de la PROPIEDAD `rayado`, nunca del estado.
    assert "['get', 'implantado']" not in bloque_solido
    assert "['get', 'implantado']" not in bloque_rayado
    # La capa punteada por estado ya no existe.
    assert "ftth-cables-no-imp-layer" not in capas

    carpetas = (RAIZ / "frontend" / "src" / "islands" / "LayersIsland.tsx").read_text(encoding="utf-8")
    assert "filterBaseCablesRayado" in carpetas
    assert 'setFilter("ftth-cables-rayado-layer", filterBaseCablesRayado)' in carpetas
    assert 'setFilter("ftth-cables-rayado-layer", ["all", filterBaseCablesRayado, hideCondition])' in carpetas
    assert '["!=", ["get", "rayado"], true]' in carpetas
    assert "ftth-cables-no-imp-layer" not in carpetas
    assert "['get', 'implantado']" not in carpetas.split("filterBaseCablesImp", 1)[1].split("\n", 1)[0]

    mapa = (RAIZ / "frontend" / "src" / "lib" / "map" / "mapa.ts").read_text(encoding="utf-8")
    assert not (RAIZ / "frontend" / "js" / "mapa" / "ftth-mapa.js").exists()
    assert "'ftth-cables-rayado-layer'" in mapa
    assert "ftth-cables-no-imp-layer" not in mapa

    tiles = (RAIZ / "frontend" / "src" / "lib" / "map" / "tiles.ts").read_text(encoding="utf-8")
    assert not (RAIZ / "frontend" / "js" / "mapa" / "ftth-tiles.js").exists()
    assert "'ftth-cables-rayado-layer'" in tiles
    assert "ftth-cables-no-imp-layer" not in tiles

