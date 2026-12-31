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


def test_validacion_red_aislamiento_tenant_y_llamador_interno(monkeypatch):
    import asyncio
    import uuid
    import httpx
    from app import config
    from app.api.ftth_validacion import validacion_red
    from app.auth import hash_password
    from app.database import SessionLocal
    from app.main import app
    from app.models.auth import Usuario
    from app.models.spatial import MapProject

    def _req(ruta: str, headers=None):
        async def _hacer():
            transporte = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cli:
                return await cli.get(ruta, headers=headers)
        return asyncio.run(_hacer())

    db = SessionLocal()
    proy_t2 = MapProject(tenant_id=2, name="Proyecto Validacion T2", center_lat=7.0, center_lon=-72.0, zoom=12)
    db.add(proy_t2)
    db.commit()
    db.refresh(proy_t2)

    u1_id = u2_id = None
    try:
        # Llamador interno Python (como reportes_mod/metricas.py) sigue funcionando con 2 args
        interno = validacion_red(proy_t2.id, db)
        assert interno["proyecto_id"] == proy_t2.id

        # Acceso HTTP propio (tenant 1) -> 200; cruzado (tenant 2 desde dev tenant 1) -> 404
        assert _req("/api/proyectos/1/validacion-red").status_code == 200
        assert _req(f"/api/proyectos/{proy_t2.id}/validacion-red").status_code == 404

        # Verificación con AUTH_ENABLED=True para ambos tenants
        monkeypatch.setattr(config, "AUTH_ENABLED", True)
        monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)
        u1_name, u2_name = f"val1_{uuid.uuid4().hex[:6]}", f"val2_{uuid.uuid4().hex[:6]}"
        u1 = Usuario(tenant_id=1, username=u1_name, password_hash=hash_password("sec123"), rol="lectura", activo=True)
        u2 = Usuario(tenant_id=2, username=u2_name, password_hash=hash_password("sec123"), rol="lectura", activo=True)
        db.add_all([u1, u2])
        db.commit()
        u1_id, u2_id = u1.id, u2.id

        async def _login(u):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://prueba") as cli:
                r = await cli.post("/api/auth/login", json={"username": u, "password": "sec123"})
                return {"Authorization": f"Bearer {r.json()['access_token']}"}

        h1 = asyncio.run(_login(u1_name))
        h2 = asyncio.run(_login(u2_name))
        assert _req(f"/api/proyectos/{proy_t2.id}/validacion-red", headers=h1).status_code == 404
        assert _req(f"/api/proyectos/{proy_t2.id}/validacion-red", headers=h2).status_code == 200
    finally:
        for uid in (u1_id, u2_id):
            if uid:
                db.query(Usuario).filter(Usuario.id == uid).delete()
        db.delete(proy_t2)
        db.commit()
        db.close()

