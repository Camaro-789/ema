"""Pruebas unitarias del motor BOM recortado con Shapely, snapshot congelado y XLSX."""
from __future__ import annotations

import asyncio
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Usuario
from app.models.ftth_models import FtthElemento, FtthTipo
from app.models.spatial import MapProject


def _req(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cli:
            return await cli.request(metodo, ruta, **kwargs)

    return asyncio.run(_hacer())


def _setup_proyecto_bom(tenant_id: int = 303):
    username = f"bom_t{tenant_id}_{uuid.uuid4().hex[:6]}"
    password = "Password123!"
    with SessionLocal() as db:
        u = Usuario(
            tenant_id=tenant_id,
            username=username,
            password_hash=hash_password(password),
            rol="admin",
            activo=True,
        )
        p = MapProject(
            tenant_id=tenant_id,
            name="Proyecto BOM",
            center_lat=0.0,
            center_lon=0.0,
            zoom=14,
        )
        db.add_all([u, p])
        db.flush()

        t_poste = FtthTipo(proyecto_id=p.id, tenant_id=tenant_id, categoria="poste", nombre_id="Poste Concreto")
        t_caja = FtthTipo(proyecto_id=p.id, tenant_id=tenant_id, categoria="cajanap", nombre_id="NAP 16")
        t_manga = FtthTipo(proyecto_id=p.id, tenant_id=tenant_id, categoria="manga", nombre_id="Manga 24")
        t_cab_sub = FtthTipo(proyecto_id=p.id, tenant_id=tenant_id, categoria="cables", nombre_id="ADSS 48H")
        db.add_all([t_poste, t_caja, t_manga, t_cab_sub])
        db.flush()

        # Polígono cuadrado [0,0] -> [0.002, 0.002] (~222m x ~222m)
        poste_in = FtthElemento(
            proyecto_id=p.id, tenant_id=tenant_id, tipo_id=t_poste.id,
            categoria="poste", lat=0.001, lon=0.001, propiedades_instancia={"implantado": False},
        )
        poste_out = FtthElemento(
            proyecto_id=p.id, tenant_id=tenant_id, tipo_id=t_poste.id,
            categoria="poste", lat=0.01, lon=0.01, propiedades_instancia={"implantado": False},
        )
        caja_in = FtthElemento(
            proyecto_id=p.id, tenant_id=tenant_id, tipo_id=t_caja.id,
            categoria="cajanap", lat=0.0012, lon=0.0012, propiedades_instancia={"implantado": False},
        )
        manga_in = FtthElemento(
            proyecto_id=p.id, tenant_id=tenant_id, tipo_id=t_manga.id,
            categoria="manga", lat=0.0008, lon=0.0008, propiedades_instancia={"implantado": False},
        )
        # Cable que CRUZA el polígono de lon=-0.002 a lon=0.004 en lat=0.001:
        # solo 1/3 (~222m de ~667m) cae DENTRO del polígono.
        cable_cruce = FtthElemento(
            proyecto_id=p.id, tenant_id=tenant_id, tipo_id=t_cab_sub.id,
            categoria="cables",
            coords_json=[[-0.002, 0.001], [0.004, 0.001]],
            propiedades_instancia={"implantado": False, "nombre": "Troncal Cruce"},
        )
        db.add_all([poste_in, poste_out, caja_in, manga_in, cable_cruce])
        db.commit()
        ids = {
            "proyecto_id": p.id,
            "t_cab_sub_id": t_cab_sub.id,
        }
    res = _req("POST", "/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    headers = {"Authorization": f"Bearer {res.json()['access_token']}"}
    return headers, ids


def test_bom_recorte_shapely_prioridad_subtipo_snapshot_y_xlsx(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    headers, ids = _setup_proyecto_bom()
    pid = ids["proyecto_id"]

    assert _req("POST", "/api/costos/seed-mvp", headers=headers).status_code == 200

    # Crear insumo específico ADSS 48H (carrete 1000m = 2000 USD -> 2.00 USD/m)
    cats = _req("GET", "/api/costos/categorias", headers=headers).json()
    cat_cables = next(c for c in cats if c["codigo"] == "cables")
    r_sub = _req("POST", "/api/costos/insumos", headers=headers, json={
        "categoria_id": cat_cables["id"],
        "sku": "CAB-ADSS-48H",
        "nombre": "ADSS 48H Subtipo",
        "unidad_base": "m",
        "unidad_compra": "carrete",
        "factor_conversion": 1000.0,
        "precio_compra": 2000.0,
        "moneda": "USD",
    })
    assert r_sub.status_code == 200
    ins_sub_id = r_sub.json()["id"]

    # Regla por SUBTIPO (debe tener prioridad sobre la regla genérica de "cables")
    r_reg = _req("POST", "/api/costos/reglas", headers=headers, json={
        "nombre": "Cable ADSS 48H específico",
        "objetivo_categoria": "cables",
        "objetivo_tipo_id": ids["t_cab_sub_id"],
        "insumo_id": ins_sub_id,
        "base_calculo": "por_metro_cable",
        "cantidad_por_base": 1.0,
        "etiqueta_aplicacion": "Subtipo ADSS 48H",
        "merma_pct": 10.0,
    })
    assert r_reg.status_code == 200

    poly = {
        "type": "Polygon",
        "coordinates": [[[0.0, 0.0], [0.002, 0.0], [0.002, 0.002], [0.0, 0.002], [0.0, 0.0]]],
    }
    r_calc = _req("POST", "/api/costos/cotizaciones/calcular", headers=headers, json={
        "proyecto_id": pid,
        "poligono_geojson": poly,
        "alcance": "todo",
        "merma_global_pct": 5.0,
        "moneda": "USD",
        "impuesto_pct": 16.0,
    })
    assert r_calc.status_code == 200, r_calc.text
    bom = r_calc.json()

    conteos = bom["resumen_poligono_json"]["conteo_por_categoria"]
    assert conteos["poste"] == 1
    assert conteos["cajanap"] == 1
    assert conteos["manga"] == 1

    # Cable recortado: ~222.4m dentro de ~667.2m completos
    metros_dentro = bom["resumen_poligono_json"]["cables_metros_dentro"]
    metros_completos = bom["resumen_poligono_json"]["cables_metros_completos"]
    assert 200 < metros_dentro < 245, f"metros_dentro inesperado: {metros_dentro}"
    assert 640 < metros_completos < 690, f"metros_completos inesperado: {metros_completos}"

    por_sku = {l["sku_snapshot"]: l for l in bom["lineas"]}
    # Poste: 2 flejes (1 lado A + 1 lado B) + 2 herrajes (más 1 herraje de caja + 1 herraje de manga)
    assert por_sku["HER-FLEJE"]["cantidad_base"] == 2.0
    assert por_sku["CAJ-NAP-16"]["cantidad_base"] == 1.0
    assert por_sku["MAN-EMP-24"]["cantidad_base"] == 1.0
    # Prioridad subtipo sobre categoría genérica
    assert "CAB-ADSS-48H" in por_sku
    assert "CAB-FO-GEN" not in por_sku
    linea_cab = por_sku["CAB-ADSS-48H"]
    assert linea_cab["precio_unitario_snapshot"] == 2.0
    assert linea_cab["merma_pct"] == 10.0
    assert linea_cab["cantidad_final"] > linea_cab["cantidad_base"]

    # Guardar snapshot congelado
    r_save = _req("POST", "/api/costos/cotizaciones", headers=headers, json={
        "proyecto_id": pid,
        "titulo": "Snapshot Polígono",
        "poligono_geojson": poly,
        "area_m2": bom["area_m2"],
        "perimetro_m": bom["perimetro_m"],
        "alcance_filtro": bom["alcance_filtro"],
        "merma_global_pct": bom["merma_global_pct"],
        "moneda_visualizacion": bom["moneda_visualizacion"],
        "tasa_snapshot": bom["tasa_snapshot"],
        "impuesto_pct": bom["impuesto_pct"],
        "resumen_poligono_json": bom["resumen_poligono_json"],
        "lineas": bom["lineas"],
    })
    assert r_save.status_code == 200, r_save.text
    cot = r_save.json()
    subtotal_congelado = cot["subtotal"]

    # Cambiar el precio del insumo en catálogo NO debe alterar el snapshot guardado
    assert _req("POST", f"/api/costos/insumos/{ins_sub_id}/precios", headers=headers, json={
        "moneda": "USD", "precio_compra": 9999.0, "observaciones": "Subida posterior"
    }).status_code == 200
    cot_relectura = _req("GET", f"/api/costos/cotizaciones/{cot['id']}", headers=headers).json()
    assert cot_relectura["subtotal"] == subtotal_congelado

    # Exportar XLSX real (ZIP PK\x03\x04)
    r_xlsx = _req("GET", f"/api/costos/cotizaciones/{cot['id']}/xlsx", headers=headers)
    assert r_xlsx.status_code == 200
    assert r_xlsx.content[:4] == b"PK\x03\x04"
    assert len(r_xlsx.content) > 2000
