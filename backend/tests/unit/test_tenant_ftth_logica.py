"""Pruebas de aislamiento multi-tenant en `ftth_logica_mod`."""
from __future__ import annotations

import asyncio
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Usuario
import app.models.ftth_logica as logica
import app.models.ftth_models as fisicos
from app.models.spatial import MapProject


def _peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cli:
            return await cli.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _crear_escenario_dos_tenants():
    """Crea proyecto/tipos/caja/poste/cable en tenant 1 y tenant 2 en BD de prueba."""
    db = SessionLocal()
    proy1 = MapProject(tenant_id=1, name=f"P1-{uuid.uuid4().hex[:6]}", center_lat=7.0, center_lon=-72.0, zoom=12)
    proy2 = MapProject(tenant_id=2, name=f"P2-{uuid.uuid4().hex[:6]}", center_lat=7.0, center_lon=-72.0, zoom=12)
    db.add_all([proy1, proy2])
    db.commit()
    db.refresh(proy1)
    db.refresh(proy2)

    t1_nap = fisicos.FtthTipo(tenant_id=1, proyecto_id=proy1.id, categoria="cajanap", nombre_id="NAP-T1", propiedades={})
    t2_nap = fisicos.FtthTipo(tenant_id=2, proyecto_id=proy2.id, categoria="cajanap", nombre_id="NAP-T2", propiedades={})
    t1_cab = fisicos.FtthTipo(
        tenant_id=1,
        proyecto_id=proy1.id,
        categoria="cables",
        nombre_id="CAB-T1",
        propiedades={"estructura": "drop", "fibras": 2, "looses": 1, "fibrasLoose": 2},
    )
    t2_cab = fisicos.FtthTipo(
        tenant_id=2,
        proyecto_id=proy2.id,
        categoria="cables",
        nombre_id="CAB-T2",
        propiedades={"estructura": "drop", "fibras": 2, "looses": 1, "fibrasLoose": 2},
    )
    db.add_all([t1_nap, t2_nap, t1_cab, t2_cab])
    db.commit()

    caja1 = fisicos.FtthElemento(
        tenant_id=1, proyecto_id=proy1.id, tipo_id=t1_nap.id, categoria="cajanap", lat=7.0, lon=-72.0, propiedades_instancia={}
    )
    caja2 = fisicos.FtthElemento(
        tenant_id=2, proyecto_id=proy2.id, tipo_id=t2_nap.id, categoria="cajanap", lat=7.0, lon=-72.0, propiedades_instancia={}
    )
    cable1 = fisicos.FtthElemento(
        tenant_id=1, proyecto_id=proy1.id, tipo_id=t1_cab.id, categoria="cables",
        coords_json=[[-72.0, 7.0], [-72.001, 7.001]], propiedades_instancia={},
    )
    cable2 = fisicos.FtthElemento(
        tenant_id=2, proyecto_id=proy2.id, tipo_id=t2_cab.id, categoria="cables",
        coords_json=[[-72.0, 7.0], [-72.001, 7.001]], propiedades_instancia={},
    )
    db.add_all([caja1, caja2, cable1, cable2])
    db.commit()
    for obj in (caja1, caja2, cable1, cable2):
        db.refresh(obj)
    return db, {
        "proy1": proy1,
        "proy2": proy2,
        "caja1": caja1,
        "caja2": caja2,
        "cable1": cable1,
        "cable2": cable2,
        "usuarios": [],
    }


def _headers_tenant(db, ctx, tenant_id: int, rol: str = "admin") -> dict:
    username = f"t{tenant_id}_{uuid.uuid4().hex[:6]}"
    usuario = Usuario(
        tenant_id=tenant_id,
        username=username,
        password_hash=hash_password("sec123"),
        rol=rol,
        activo=True,
    )
    db.add(usuario)
    db.commit()
    db.refresh(usuario)
    ctx["usuarios"].append(usuario.id)
    res = _peticion("POST", "/api/auth/login", json={"username": username, "password": "sec123"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _limpiar_escenario(db, ctx):
    try:
        for uid in ctx.get("usuarios", []):
            db.query(Usuario).filter(Usuario.id == uid).delete()
        logica.borrar_datos_del_proyecto(db, ctx["proy1"].id)
        logica.borrar_datos_del_proyecto(db, ctx["proy2"].id)
        db.delete(ctx["proy1"])
        db.delete(ctx["proy2"])
        db.commit()
    finally:
        db.close()


def test_nodo_dto_aislamiento_tenant(monkeypatch):
    from app.api.ftth_logica_mod.nodo_dto import obtener_nodo

    db, ctx = _crear_escenario_dos_tenants()
    try:
        # Llamador interno Python (usado por mutaciones_nodo.py) conserva firma de 2 args
        assert obtener_nodo(ctx["caja2"].id, db)["nodo"]["box_id"] == ctx["caja2"].id

        # Dev tenant 1: acceso propio 200, acceso cruzado a tenant 2 -> 404
        assert _peticion("GET", f"/api/elementos/{ctx['caja1'].id}/nodo").status_code == 200
        assert _peticion("GET", f"/api/elementos/{ctx['caja2'].id}/nodo").status_code == 404

        monkeypatch.setattr(config, "AUTH_ENABLED", True)
        monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)
        h1 = _headers_tenant(db, ctx, 1)
        h2 = _headers_tenant(db, ctx, 2)
        assert _peticion("GET", f"/api/elementos/{ctx['caja2'].id}/nodo", headers=h1).status_code == 404
        assert _peticion("GET", f"/api/elementos/{ctx['caja2'].id}/nodo", headers=h2).status_code == 200
    finally:
        _limpiar_escenario(db, ctx)


def test_bandejas_dispositivos_aislamiento_tenant():
    from app.api.ftth_logica_mod.bandejas_dispositivos import DispositivoCreate, crear_dispositivo

    db, ctx = _crear_escenario_dos_tenants()
    try:
        # Llamador interno Python (usado por elementos_crud.py) conserva firma de 3 args
        interno = crear_dispositivo(
            ctx["caja2"].id,
            DispositivoCreate(tipo="splitter", division="1x4"),
            db,
        )
        assert interno["puertos_out"] == 4

        # Propio (tenant 1) -> 200; cruzado (tenant 2) -> 404
        assert _peticion(
            "POST", f"/api/elementos/{ctx['caja1'].id}/bandejas", json={"tipo": "empalme", "slots": 12}
        ).status_code == 200
        assert _peticion(
            "POST", f"/api/elementos/{ctx['caja2'].id}/bandejas", json={"tipo": "empalme", "slots": 12}
        ).status_code == 404

        assert _peticion(
            "POST", f"/api/elementos/{ctx['caja1'].id}/dispositivos", json={"tipo": "splitter", "division": "1x4"}
        ).status_code == 200
        assert _peticion(
            "POST", f"/api/elementos/{ctx['caja2'].id}/dispositivos", json={"tipo": "splitter", "division": "1x4"}
        ).status_code == 404

        assert _peticion("GET", f"/api/elementos/{ctx['caja1'].id}/puertos").status_code == 200
        assert _peticion("GET", f"/api/elementos/{ctx['caja2'].id}/puertos").status_code == 404
    finally:
        _limpiar_escenario(db, ctx)


def test_cables_hilos_aislamiento_tenant():
    from app.api.ftth_logica_mod.cables_hilos import materializar_hilos

    db, ctx = _crear_escenario_dos_tenants()
    try:
        # Llamador interno Python mantiene su firma sin `usuario`
        materializar_hilos(ctx["cable2"].id, False, db)
        f2 = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.elemento_id == ctx["cable2"].id).first()
        assert f2 is not None

        # 1. materializar-hilos: propio 200, cruzado 404
        assert _peticion("POST", f"/api/cables/{ctx['cable1'].id}/materializar-hilos").status_code == 200
        assert _peticion("POST", f"/api/cables/{ctx['cable2'].id}/materializar-hilos").status_code == 404
        f1 = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.elemento_id == ctx["cable1"].id).first()
        assert f1 is not None

        # 2. obtener_hilos: propio 200, cruzado 404
        assert _peticion("GET", f"/api/cables/{ctx['cable1'].id}/hilos").status_code == 200
        assert _peticion("GET", f"/api/cables/{ctx['cable2'].id}/hilos").status_code == 404

        # 3. actualizar_fibra: propio 200, cruzado 404
        assert _peticion("PUT", f"/api/fibras/{f1.id}", json={"estado": "libre"}).status_code == 200
        assert _peticion("PUT", f"/api/fibras/{f2.id}", json={"estado": "libre"}).status_code == 404

        # 4. actualizar_extremo: propio 200, fibra cruzada 404, nodo cruzado en fibra propia 404
        assert _peticion(
            "PUT", f"/api/fibras/{f1.id}/extremos/A", json={"nodo_id": ctx["caja1"].id}
        ).status_code == 200
        assert _peticion(
            "PUT", f"/api/fibras/{f1.id}/extremos/B", json={"nodo_id": ctx["caja2"].id}
        ).status_code == 404
        assert _peticion(
            "PUT", f"/api/fibras/{f2.id}/extremos/A", json={"nodo_id": ctx["caja2"].id}
        ).status_code == 404

        # 5. listar_cables: propio 200, cruzado 404
        assert _peticion("GET", f"/api/proyectos/{ctx['proy1'].id}/cables").status_code == 200
        assert _peticion("GET", f"/api/proyectos/{ctx['proy2'].id}/cables").status_code == 404

        # 6. materializar_todos: propio 200, cruzado 404
        assert _peticion("POST", f"/api/proyectos/{ctx['proy1'].id}/materializar-todos").status_code == 200
        assert _peticion("POST", f"/api/proyectos/{ctx['proy2'].id}/materializar-todos").status_code == 404
    finally:
        _limpiar_escenario(db, ctx)


def test_division_cables_aislamiento_tenant():
    db, ctx = _crear_escenario_dos_tenants()
    try:
        t1_pos = fisicos.FtthTipo(tenant_id=1, proyecto_id=ctx["proy1"].id, categoria="poste", nombre_id="POS-T1", propiedades={})
        t1_cab = db.query(fisicos.FtthTipo).filter(fisicos.FtthTipo.proyecto_id == ctx["proy1"].id, fisicos.FtthTipo.categoria == "cables").first()
        db.add(t1_pos)
        db.commit()

        p_a = fisicos.FtthElemento(tenant_id=1, proyecto_id=ctx["proy1"].id, tipo_id=t1_pos.id, categoria="poste", lat=7.000, lon=-72.000, propiedades_instancia={})
        p_m = fisicos.FtthElemento(tenant_id=1, proyecto_id=ctx["proy1"].id, tipo_id=t1_pos.id, categoria="poste", lat=7.001, lon=-72.000, propiedades_instancia={})
        p_b = fisicos.FtthElemento(tenant_id=1, proyecto_id=ctx["proy1"].id, tipo_id=t1_pos.id, categoria="poste", lat=7.002, lon=-72.000, propiedades_instancia={})
        db.add_all([p_a, p_m, p_b])
        db.commit()

        ctx["caja1"].poste_ref_id = p_m.id
        ctx["caja1"].lat = 7.001
        ctx["caja1"].lon = -72.000
        cable_div = logica.crear_elemento_en_db(
            db,
            proyecto_id=ctx["proy1"].id,
            tipo_id=t1_cab.id,
            categoria="cables",
            coords_json=[[-72.000, 7.000], [-72.000, 7.001], [-72.000, 7.002]],
            propiedades_instancia={"nombre": "CABLE DIV T1", "postes_intermedios": [p_a.id, p_m.id, p_b.id]},
            commit=True,
        )

        # Cruzados -> 404 (tanto nodo/cable T2 como nodo T1 + cable T2)
        assert _peticion("POST", f"/api/elementos/{ctx['caja2'].id}/cables/{ctx['cable2'].id}/dividir").status_code == 404
        assert _peticion("POST", f"/api/elementos/{ctx['caja1'].id}/cables/{ctx['cable2'].id}/dividir").status_code == 404
        assert _peticion("POST", f"/api/elementos/{ctx['caja2'].id}/cables/{ctx['cable2'].id}/sangrar").status_code == 404
        assert _peticion("POST", f"/api/elementos/{ctx['caja1'].id}/cables/{ctx['cable2'].id}/sangrar").status_code == 404

        # Propio (tenant 1) -> 200
        assert _peticion("POST", f"/api/elementos/{ctx['caja1'].id}/cables/{cable_div.id}/sangrar").status_code == 200
        assert _peticion("POST", f"/api/elementos/{ctx['caja1'].id}/cables/{cable_div.id}/dividir").status_code == 200
    finally:
        _limpiar_escenario(db, ctx)


def test_empalmes_trazas_aislamiento_tenant(monkeypatch):
    from app import config
    from app.api.ftth_logica_mod.cables_hilos import materializar_hilos
    from app.api.ftth_logica_mod.empalmes_trazas import FusionesSync, sincronizar_fusiones_diagrama

    db, ctx = _crear_escenario_dos_tenants()
    try:
        materializar_hilos(ctx["cable1"].id, False, db)
        materializar_hilos(ctx["cable2"].id, False, db)
        f1_a, f1_b = db.query(logica.FtthCableFibra).filter(
            logica.FtthCableFibra.elemento_id == ctx["cable1"].id
        ).all()[:2]
        f2_a, f2_b = db.query(logica.FtthCableFibra).filter(
            logica.FtthCableFibra.elemento_id == ctx["cable2"].id
        ).all()[:2]

        emp2 = logica.FtthEmpalme(
            proyecto_id=ctx["proy2"].id,
            nodo_id=ctx["caja2"].id,
            fibra_a_id=f2_a.id,
            fibra_b_id=f2_b.id,
            tipo="paso",
        )
        db.add(emp2)
        db.commit()
        db.refresh(emp2)

        # Llamador interno Python conserva su firma de 3 args
        assert sincronizar_fusiones_diagrama(ctx["caja1"].id, FusionesSync(fusiones=[]), db)["status"] == "ok"

        # Propio (tenant 1) crear / actualizar / conexiones-sincronizar / eliminar -> 200
        res_cr = _peticion(
            "POST",
            f"/api/elementos/{ctx['caja1'].id}/empalmes",
            json={"fibra_a_id": f1_a.id, "fibra_b_id": f1_b.id},
        )
        assert res_cr.status_code == 200, res_cr.text
        emp1_id = res_cr.json()["id"]

        assert _peticion(
            "PUT",
            f"/api/elementos/{ctx['caja1'].id}/empalmes/{emp1_id}",
            json={"etiqueta": "OK-T1"},
        ).status_code == 200
        assert _peticion(
            "DELETE",
            f"/api/elementos/{ctx['caja1'].id}/empalmes/{emp1_id}",
        ).status_code == 200
        assert _peticion(
            "PUT",
            f"/api/elementos/{ctx['caja1'].id}/empalmes/fusiones",
            json={"fusiones": []},
        ).status_code == 200

        monkeypatch.setattr(config, "POP_V25_ENABLED", True)
        assert _peticion(
            "POST",
            f"/api/elementos/{ctx['caja1'].id}/conexiones-sincronizar",
            json={"conexiones": []},
        ).status_code == 200

        # Cruzado (tenant 2 desde dev tenant 1) -> 404
        assert _peticion(
            "POST",
            f"/api/elementos/{ctx['caja2'].id}/empalmes",
            json={"fibra_a_id": f2_a.id, "fibra_b_id": f2_b.id},
        ).status_code == 404
        # IDs secundarios de otro proyecto/tenant en nodo propio -> 404
        d1 = logica.FtthDispositivo(proyecto_id=ctx["proy1"].id, elemento_id=ctx["caja1"].id, tipo="splitter", division="1x2")
        d2 = logica.FtthDispositivo(proyecto_id=ctx["proy2"].id, elemento_id=ctx["caja2"].id, tipo="splitter", division="1x2")
        db.add_all([d1, d2])
        db.flush()
        p1_in = logica.FtthPuerto(proyecto_id=ctx["proy1"].id, elemento_id=ctx["caja1"].id, dispositivo_id=d1.id, puerto_no=1, direccion="IN", estado="libre")
        p1_out = logica.FtthPuerto(proyecto_id=ctx["proy1"].id, elemento_id=ctx["caja1"].id, dispositivo_id=d1.id, puerto_no=1, direccion="OUT", estado="libre")
        p2_out = logica.FtthPuerto(proyecto_id=ctx["proy2"].id, elemento_id=ctx["caja2"].id, dispositivo_id=d2.id, puerto_no=1, direccion="OUT", estado="libre")
        db.add_all([p1_in, p1_out, p2_out])
        db.commit()

        assert _peticion(
            "POST",
            f"/api/elementos/{ctx['caja1'].id}/empalmes",
            json={"fibra_a_id": f2_a.id, "fibra_b_id": f1_b.id},
        ).status_code == 404
        assert _peticion(
            "POST",
            f"/api/elementos/{ctx['caja1'].id}/empalmes",
            json={"fibra_a_id": f1_a.id, "fibra_b_id": f2_b.id},
        ).status_code == 404
        assert _peticion(
            "POST",
            f"/api/elementos/{ctx['caja1'].id}/empalmes",
            json={"puerto_origen_id": p2_out.id, "puerto_id": p1_out.id},
        ).status_code == 404
        assert _peticion(
            "POST",
            f"/api/elementos/{ctx['caja1'].id}/empalmes",
            json={"puerto_origen_id": p1_in.id, "puerto_id": p2_out.id},
        ).status_code == 404
        assert _peticion(
            "POST",
            f"/api/elementos/{ctx['caja1'].id}/empalmes",
            json={"puerto_origen_id": p1_in.id, "puerto_id": p1_out.id},
        ).status_code == 200
        assert _peticion(
            "PUT",
            f"/api/elementos/{ctx['caja2'].id}/empalmes/fusiones",
            json={"fusiones": []},
        ).status_code == 404
        assert _peticion(
            "PUT",
            f"/api/elementos/{ctx['caja2'].id}/empalmes/{emp2.id}",
            json={"etiqueta": "MAL"},
        ).status_code == 404
        assert _peticion(
            "DELETE",
            f"/api/elementos/{ctx['caja2'].id}/empalmes/{emp2.id}",
        ).status_code == 404
        assert _peticion(
            "POST",
            f"/api/elementos/{ctx['caja2'].id}/conexiones-sincronizar",
            json={"conexiones": []},
        ).status_code == 404
    finally:
        _limpiar_escenario(db, ctx)


def test_mutaciones_nodo_aislamiento_tenant():
    from app.api.ftth_logica_mod.cables_hilos import materializar_hilos

    db, ctx = _crear_escenario_dos_tenants()
    try:
        materializar_hilos(ctx["cable1"].id, False, db)
        b1 = logica.FtthBandeja(proyecto_id=ctx["proy1"].id, elemento_id=ctx["caja1"].id, bandeja_no=1, slots=12)
        b2 = logica.FtthBandeja(proyecto_id=ctx["proy2"].id, elemento_id=ctx["caja2"].id, bandeja_no=1, slots=12)
        db.add_all([b1, b2])
        db.flush()

        d1 = logica.FtthDispositivo(proyecto_id=ctx["proy1"].id, elemento_id=ctx["caja1"].id, tipo="splitter", division="1x2", bandeja_id=b1.id)
        d2 = logica.FtthDispositivo(proyecto_id=ctx["proy2"].id, elemento_id=ctx["caja2"].id, tipo="splitter", division="1x2", bandeja_id=b2.id)
        db.add_all([d1, d2])
        db.flush()

        p1 = logica.FtthPuerto(proyecto_id=ctx["proy1"].id, elemento_id=ctx["caja1"].id, dispositivo_id=d1.id, puerto_no=1, direccion="OUT", estado="libre")
        p2 = logica.FtthPuerto(proyecto_id=ctx["proy2"].id, elemento_id=ctx["caja2"].id, dispositivo_id=d2.id, puerto_no=1, direccion="OUT", estado="libre")
        db.add_all([p1, p2])
        ctx["cable1"].extremo_A_id = ctx["caja1"].id
        ctx["cable2"].extremo_A_id = ctx["caja2"].id
        db.commit()

        # Cruzados -> 404 en los 7 endpoints
        assert _peticion("PUT", f"/api/elementos/{ctx['caja2'].id}/diagrama/posiciones", json={"posiciones": []}).status_code == 404
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja2'].id}/diagrama/posiciones").status_code == 404
        assert _peticion("PATCH", f"/api/elementos/{ctx['caja2'].id}/dispositivos/{d2.id}", json={"etiqueta": "X"}).status_code == 404
        assert _peticion("PATCH", f"/api/elementos/{ctx['caja2'].id}/puertos/{p2.id}", json={"bloqueado": True}).status_code == 404
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja2'].id}/dispositivos/{d2.id}").status_code == 404
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja2'].id}/cables/{ctx['cable2'].id}").status_code == 404
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja1'].id}/cables/{ctx['cable2'].id}").status_code == 404
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja2'].id}/bandejas/{b2.id}").status_code == 404

        # Propio (tenant 1) -> 200
        assert _peticion("PUT", f"/api/elementos/{ctx['caja1'].id}/diagrama/posiciones", json={"posiciones": [{"dispositivo_id": d1.id, "x": 10, "y": 20}]}).status_code == 200
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja1'].id}/diagrama/posiciones").status_code == 200
        assert _peticion("PATCH", f"/api/elementos/{ctx['caja1'].id}/dispositivos/{d1.id}", json={"etiqueta": "SP-1"}).status_code == 200
        assert _peticion("PATCH", f"/api/elementos/{ctx['caja1'].id}/puertos/{p1.id}", json={"bloqueado": True}).status_code == 200
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja1'].id}/dispositivos/{d1.id}").status_code == 200
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja1'].id}/cables/{ctx['cable1'].id}").status_code == 200
        assert _peticion("DELETE", f"/api/elementos/{ctx['caja1'].id}/bandejas/{b1.id}").status_code == 200
    finally:
        _limpiar_escenario(db, ctx)


def test_trazas_opticas_aislamiento_tenant(monkeypatch):
    from app.api.ftth_logica_mod.cables_hilos import materializar_hilos

    db, ctx = _crear_escenario_dos_tenants()
    try:
        materializar_hilos(ctx["cable1"].id, False, db)
        materializar_hilos(ctx["cable2"].id, False, db)
        f1 = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.elemento_id == ctx["cable1"].id).first()
        f2 = db.query(logica.FtthCableFibra).filter(logica.FtthCableFibra.elemento_id == ctx["cable2"].id).first()

        d1 = logica.FtthDispositivo(proyecto_id=ctx["proy1"].id, elemento_id=ctx["caja1"].id, tipo="splitter", division="1x2")
        d2 = logica.FtthDispositivo(proyecto_id=ctx["proy2"].id, elemento_id=ctx["caja2"].id, tipo="splitter", division="1x2")
        db.add_all([d1, d2])
        db.flush()

        p1 = logica.FtthPuerto(proyecto_id=ctx["proy1"].id, elemento_id=ctx["caja1"].id, dispositivo_id=d1.id, puerto_no=1, direccion="OUT", estado="libre")
        p2 = logica.FtthPuerto(proyecto_id=ctx["proy2"].id, elemento_id=ctx["caja2"].id, dispositivo_id=d2.id, puerto_no=1, direccion="OUT", estado="libre")
        db.add_all([p1, p2])
        db.flush()

        e1 = logica.FtthEmpalme(proyecto_id=ctx["proy1"].id, nodo_id=ctx["caja1"].id, fibra_a_id=f1.id, puerto_id=p1.id, tipo="conector")
        e2 = logica.FtthEmpalme(proyecto_id=ctx["proy2"].id, nodo_id=ctx["caja2"].id, fibra_a_id=f2.id, puerto_id=p2.id, tipo="conector")
        ctx["cable1"].propiedades_instancia = {"nombre": "CABLE TRAZA T1"}
        db.add_all([e1, e2])
        db.commit()

        # Propio (tenant 1) con cable real -> 200 y cable_nombre correcto
        res_traza = _peticion("GET", f"/api/fibras/{f1.id}/traza")
        assert res_traza.status_code == 200, res_traza.text
        assert res_traza.json()["cable_id"] == ctx["cable1"].id
        assert res_traza.json()["cable_nombre"] == "CABLE TRAZA T1"
        assert _peticion("GET", f"/api/continuidad-hilo?cable_id={ctx['cable1'].id}&hilo_num=1").status_code == 200
        assert _peticion("GET", f"/api/traza-luz?fibra_id={f1.id}").status_code == 200
        assert _peticion("GET", f"/api/traza-luz?puerto_id={p1.id}").status_code == 200
        assert _peticion("GET", f"/api/traza-luz?empalme_id={e1.id}").status_code == 200

        # Cruzado (tenant 2 desde dev tenant 1) -> 404
        assert _peticion("GET", f"/api/fibras/{f2.id}/traza").status_code == 404
        assert _peticion("GET", f"/api/continuidad-hilo?cable_id={ctx['cable2'].id}&hilo_num=1").status_code == 404
        assert _peticion("GET", f"/api/continuidad-hilo?cable_id={ctx['cable1'].id}&hilo_num=1&nodo_origen_id={ctx['caja2'].id}").status_code == 404
        assert _peticion("GET", f"/api/traza-luz?fibra_id={f2.id}").status_code == 404
        assert _peticion("GET", f"/api/traza-luz?puerto_id={p2.id}").status_code == 404
        assert _peticion("GET", f"/api/traza-luz?empalme_id={e2.id}").status_code == 404

        # Verificación con AUTH_ENABLED=True para tenant 2 (respaldo de plantilla CAB-T2)
        monkeypatch.setattr(config, "AUTH_ENABLED", True)
        monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)
        h2 = _headers_tenant(db, ctx, 2)
        res_traza_t2 = _peticion("GET", f"/api/fibras/{f2.id}/traza", headers=h2)
        assert res_traza_t2.status_code == 200, res_traza_t2.text
        assert res_traza_t2.json()["cable_nombre"] == "CAB-T2"
        assert _peticion("GET", f"/api/continuidad-hilo?cable_id={ctx['cable2'].id}&hilo_num=1", headers=h2).status_code == 200
        assert _peticion("GET", f"/api/traza-luz?empalme_id={e2.id}", headers=h2).status_code == 200
    finally:
        _limpiar_escenario(db, ctx)






