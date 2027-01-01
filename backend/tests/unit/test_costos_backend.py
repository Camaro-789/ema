"""Pruebas unitarias multiempresa para Catálogo de Insumos, Costos, Plantillas y Cotizaciones."""
from __future__ import annotations

import asyncio
import importlib.util
import pathlib
import tempfile
import uuid

import httpx
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Usuario
from app.models.spatial import MapProject

RAIZ_BACKEND = pathlib.Path(__file__).resolve().parents[2]


def _req(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cli:
            return await cli.request(metodo, ruta, **kwargs)

    return asyncio.run(_hacer())


def _crear_usuario_y_proyecto(tenant_id: int, rol: str = "admin"):
    username = f"costos_t{tenant_id}_{uuid.uuid4().hex[:6]}"
    password = "Password123!"
    with SessionLocal() as db:
        u = Usuario(
            tenant_id=tenant_id,
            username=username,
            password_hash=hash_password(password),
            rol=rol,
            activo=True,
        )
        p = MapProject(
            tenant_id=tenant_id,
            name=f"Proyecto Costos T{tenant_id}",
            center_lat=7.76,
            center_lon=-72.22,
            zoom=14,
        )
        db.add_all([u, p])
        db.commit()
        db.refresh(p)
        proy_id = int(p.id)
    res = _req("POST", "/api/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    headers = {"Authorization": f"Bearer {res.json()['access_token']}"}
    return headers, proy_id


def test_crud_catalogo_precios_historicos_y_aislamiento_tenant(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    h1, p1 = _crear_usuario_y_proyecto(tenant_id=101)
    h2, _p2 = _crear_usuario_y_proyecto(tenant_id=202)

    # Perfil empresa y seed MVP
    r_emp = _req("PUT", "/api/costos/empresa", headers=h1, json={
        "razon_social": "FiberNet CA",
        "documento_fiscal": "J-12345678-9",
        "moneda_base": "usd",
    })
    assert r_emp.status_code == 200, r_emp.text
    assert r_emp.json()["razon_social"] == "FiberNet CA"
    assert r_emp.json()["moneda_base"] == "USD"

    r_emp2 = _req("GET", "/api/costos/empresa", headers=h2)
    assert r_emp2.status_code == 200
    assert r_emp2.json()["razon_social"] != "FiberNet CA"

    r_seed = _req("POST", "/api/costos/seed-mvp", headers=h1)
    assert r_seed.status_code == 200, r_seed.text
    assert r_seed.json()["insumos_creados"] >= 10

    # Categoría e insumo con factor de conversión (carrete 1000m)
    r_cat = _req("POST", "/api/costos/categorias", headers=h1, json={
        "codigo": f"cat_{uuid.uuid4().hex[:5]}",
        "nombre": "Cables ADSS",
        "orden": 1,
    })
    assert r_cat.status_code == 200, r_cat.text
    cat_id = r_cat.json()["id"]

    # Tenant 2 no ve ni puede editar categoría de tenant 1
    assert _req("PUT", f"/api/costos/categorias/{cat_id}", headers=h2, json={"codigo": "x", "nombre": "X"}).status_code == 404
    assert _req("DELETE", f"/api/costos/categorias/{cat_id}", headers=h2).status_code == 404

    sku = f"CAB-{uuid.uuid4().hex[:6].upper()}"
    r_ins = _req("POST", "/api/costos/insumos", headers=h1, json={
        "categoria_id": cat_id,
        "sku": sku,
        "nombre": "ADSS 48H",
        "unidad_base": "m",
        "unidad_compra": "carrete",
        "factor_conversion": 1000.0,
        "precio_compra": 1200.0,
        "moneda": "USD",
    })
    assert r_ins.status_code == 200, r_ins.text
    ins = r_ins.json()
    ins_id = ins["id"]
    assert ins["precio_vigente"]["precio_base"] == 1.2

    # Segundo precio cierra el anterior y conserva histórico inmutable
    r_p2 = _req("POST", f"/api/costos/insumos/{ins_id}/precios", headers=h1, json={
        "moneda": "USD",
        "precio_compra": 1500.0,
        "observaciones": "Actualización Q2",
    })
    assert r_p2.status_code == 200, r_p2.text
    assert r_p2.json()["precio_base"] == 1.5

    hist = _req("GET", f"/api/costos/insumos/{ins_id}/precios", headers=h1).json()
    assert len(hist) == 2
    assert hist[0]["vigente_hasta"] is None
    assert hist[1]["vigente_hasta"] is not None

    # Aislamiento cruzado en insumo y precios
    assert _req("GET", f"/api/costos/insumos/{ins_id}/precios", headers=h2).status_code == 404
    assert _req("DELETE", f"/api/costos/insumos/{ins_id}", headers=h2).status_code == 404

    # Tasa, regla, plantilla y cotización
    r_tasa = _req("POST", "/api/costos/tasas", headers=h1, json={
        "moneda_origen": "USD",
        "moneda_destino": "VES",
        "tasa": 50.0,
    })
    assert r_tasa.status_code == 200
    assert _req("DELETE", f"/api/costos/tasas/{r_tasa.json()['id']}", headers=h2).status_code == 404

    r_regla = _req("POST", "/api/costos/reglas", headers=h1, json={
        "nombre": f"Regla {uuid.uuid4().hex[:5]}",
        "objetivo_categoria": "cables",
        "insumo_id": ins_id,
        "base_calculo": "por_metro_cable",
        "cantidad_por_base": 1.0,
        "merma_pct": 5.0,
    })
    assert r_regla.status_code == 200
    assert _req("DELETE", f"/api/costos/reglas/{r_regla.json()['id']}", headers=h2).status_code == 404

    r_pl = _req("POST", "/api/costos/plantillas", headers=h1, json={
        "tipo_documento": "cotizacion",
        "nombre": "Cotización VIP",
        "predeterminada": True,
        "config_json": {"bloques": []},
    })
    assert r_pl.status_code == 200
    pl_id = r_pl.json()["id"]
    assert _req("DELETE", f"/api/costos/plantillas/{pl_id}", headers=h2).status_code == 404

    r_cot = _req("POST", "/api/costos/cotizaciones", headers=h1, json={
        "proyecto_id": p1,
        "titulo": "Zona Centro",
        "moneda_visualizacion": "USD",
        "tasa_snapshot": {"USD->USD": 1.0},
        "impuesto_pct": 16.0,
        "plantilla_id": pl_id,
        "lineas": [{
            "insumo_id": ins_id,
            "categoria_snapshot": "Cables ADSS",
            "sku_snapshot": sku,
            "nombre_snapshot": "ADSS 48H",
            "unidad_snapshot": "m",
            "cantidad_base": 100.0,
            "merma_pct": 10.0,
            "precio_unitario_snapshot": 1.5,
            "moneda_origen": "USD",
        }],
    })
    assert r_cot.status_code == 200, r_cot.text
    cot = r_cot.json()
    assert cot["subtotal"] == 165.0
    assert cot["total"] == 191.4
    assert _req("GET", f"/api/costos/cotizaciones/{cot['id']}", headers=h2).status_code == 404
    assert _req("GET", f"/api/costos/cotizaciones/{cot['id']}/xlsx", headers=h2).status_code == 404


def test_migracion_0026_costos_en_sqlite_temporal():
    import os
    from app.database import Base

    tablas_nuevas = (
        "cotizacion_lineas",
        "cotizaciones",
        "documento_plantillas",
        "reglas_consumo",
        "insumo_precios",
        "insumos",
        "insumo_categorias",
        "monedas_tasas",
        "empresa_perfil",
    )
    with tempfile.TemporaryDirectory() as tmp:
        db_path = pathlib.Path(tmp) / "test_costos.db"
        url = f"sqlite:///{db_path.as_posix()}"
        engine = create_engine(url)
        Base.metadata.create_all(bind=engine)
        with engine.begin() as conn:
            for t in tablas_nuevas:
                conn.exec_driver_sql(f"DROP TABLE IF EXISTS {t}")
        engine.dispose()

        cfg = Config(str(RAIZ_BACKEND / "alembic.ini"))
        cfg.set_main_option("script_location", str(RAIZ_BACKEND / "migrations"))
        prev = os.environ.get("DATABASE_URL")
        os.environ["DATABASE_URL"] = url
        try:
            command.stamp(cfg, "0025_indices_escalabilidad")
            command.upgrade(cfg, "head")
            engine2 = create_engine(url)
            tablas = set(inspect(engine2).get_table_names())
            for esperada in tablas_nuevas:
                assert esperada in tablas, f"Falta tabla {esperada}"
            engine2.dispose()

            command.downgrade(cfg, "0025_indices_escalabilidad")
            engine3 = create_engine(url)
            tablas_post = set(inspect(engine3).get_table_names())
            assert "cotizaciones" not in tablas_post
            assert "insumos" not in tablas_post
            engine3.dispose()
        finally:
            if prev is None:
                os.environ.pop("DATABASE_URL", None)
            else:
                os.environ["DATABASE_URL"] = prev


def test_ficha_campo_caja_manga_armario_y_aislamiento_tenant(monkeypatch):
    from app.models.ftth_models import FtthElemento, FtthTipo

    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    h1, p1 = _crear_usuario_y_proyecto(tenant_id=404)
    h2, _p2 = _crear_usuario_y_proyecto(tenant_id=505)

    with SessionLocal() as db:
        t_caja = FtthTipo(proyecto_id=p1, tenant_id=404, categoria="cajanap", nombre_id="NAP 16")
        t_manga = FtthTipo(proyecto_id=p1, tenant_id=404, categoria="manga", nombre_id="Manga 24")
        t_arm = FtthTipo(proyecto_id=p1, tenant_id=404, categoria="armario", nombre_id="POP Central")
        db.add_all([t_caja, t_manga, t_arm])
        db.flush()

        e_caja = FtthElemento(proyecto_id=p1, tenant_id=404, tipo_id=t_caja.id, categoria="cajanap", lat=7.7, lon=-72.2, propiedades_instancia={"nombre": "NAP-01"})
        e_manga = FtthElemento(proyecto_id=p1, tenant_id=404, tipo_id=t_manga.id, categoria="manga", lat=7.71, lon=-72.21, propiedades_instancia={"nombre": "MAN-01"})
        e_arm = FtthElemento(proyecto_id=p1, tenant_id=404, tipo_id=t_arm.id, categoria="armario", lat=7.72, lon=-72.22, propiedades_instancia={"nombre": "ARM-01"})
        db.add_all([e_caja, e_manga, e_arm])
        db.commit()
        ids = (e_caja.id, e_manga.id, e_arm.id)

    for elem_id, tipo_esp in zip(ids, ("ficha_caja", "ficha_manga", "ficha_armario")):
        r = _req("GET", f"/api/costos/fichas/{elem_id}", headers=h1)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["tipo_documento"] == tipo_esp
        assert len(data["checklist_defecto"]) > 0
        # Cross-tenant MUST return 404
        assert _req("GET", f"/api/costos/fichas/{elem_id}", headers=h2).status_code == 404
