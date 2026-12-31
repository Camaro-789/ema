"""Pruebas de concurrencia optimista (`base_revision` -> 409) en PUT /api/elementos/{id}."""
import asyncio

import httpx

from app.database import SessionLocal
from app.main import app
from app.models import ftth_models as models


def test_put_elemento_valida_base_revision_y_retorna_409_si_obsoleta():
    db = SessionLocal()
    try:
        el = db.query(models.FtthElemento).first()
        assert el is not None, "La base sintética debe contener al menos un elemento"
        elem_id = el.id
        rev_inicial = int(el.revision or 0)
    finally:
        db.close()

    async def _run():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as client:
            # 1. Guardar con base_revision vigente -> 200 y sube revision
            resp_ok = await client.put(
                f"/api/elementos/{elem_id}",
                json={"base_revision": rev_inicial, "propiedades_instancia": {"obs_test": "r1"}},
            )
            assert resp_ok.status_code == 200, resp_ok.text
            body_ok = resp_ok.json()
            assert body_ok["revision"] == rev_inicial + 1
            assert body_ok["feature"]["properties"]["revision"] == rev_inicial + 1

            # 2. Reintentar con la revisión vieja -> 409 Conflict
            resp_conflicto = await client.put(
                f"/api/elementos/{elem_id}",
                json={"base_revision": rev_inicial, "propiedades_instancia": {"obs_test": "r_vieja"}},
            )
            assert resp_conflicto.status_code == 409

            # 3. Compatibilidad hacia atrás sin base_revision -> 200 y vuelve a incrementar
            resp_compat = await client.put(
                f"/api/elementos/{elem_id}",
                json={"propiedades_instancia": {"obs_test": "r2"}},
            )
            assert resp_compat.status_code == 200, resp_compat.text
            assert resp_compat.json()["revision"] == rev_inicial + 2

    asyncio.run(_run())
