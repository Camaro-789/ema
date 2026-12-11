"""Integración OLT/ONT con adaptador simulado (Fase D)."""
import asyncio

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def _crear_olt() -> int:
    tipos = peticion("GET", "/api/tipos/olt?proyecto_id=1").json()
    assert tipos, "El proyecto sintético debe tener un tipo OLT"
    res = peticion("POST", "/api/elementos/", json={
        "proyecto_id": 1,
        "tipo_id": tipos[0]["id"],
        "categoria": "olt",
        "lat": 8.111,
        "lon": -70.111,
        "propiedades_instancia": {"nombre": "OLT PRUEBA INTEGRACIÓN"},
    })
    assert res.status_code == 200, res.text
    return int((res.json().get("properties") or {}).get("id"))


def test_sincronizacion_onus_alarmas_y_aprovisionamiento():
    olt_id = _crear_olt()
    try:
        res = peticion("POST", f"/api/olt/elementos/{olt_id}/sincronizar", json={
            "adaptador": "simulado",
            "config": {"onus": 4, "prefijo": "OLTTEST"},
        })
        assert res.status_code == 200, res.text
        assert res.json()["onus"] == 4
        assert res.json()["alarmas"] >= 2

        onus = peticion("GET", f"/api/olt/elementos/{olt_id}/onus").json()
        assert len(onus) == 4
        assert {o["serial"] for o in onus} == {f"OLTTEST-{i:04d}" for i in range(1, 5)}
        estados = {o["estado"] for o in onus}
        assert "degradado" in estados and "offline" in estados

        alarmas = peticion("GET", f"/api/olt/elementos/{olt_id}/alarmas").json()
        assert any(a["severidad"] == "critica" for a in alarmas)

        res = peticion("POST", f"/api/olt/elementos/{olt_id}/aprovisionar", json={
            "serial": "NUEVA-ONU-001",
            "mac": "AA:BB:CC:00:00:01",
            "modelo": "HG8245H",
            "puerto_pon": "PON 1",
        })
        assert res.status_code == 200, res.text
        assert res.json()["estado"] == "provisionando"

        # Serial repetido: 400
        res = peticion("POST", f"/api/olt/elementos/{olt_id}/aprovisionar", json={
            "serial": "NUEVA-ONU-001",
        })
        assert res.status_code == 400

        alarma = next(a for a in alarmas if a["activa"])
        res = peticion("POST", f"/api/olt/alarmas/{alarma['id']}/reconocer")
        assert res.status_code == 200, res.text
        assert res.json()["activa"] is False

        resumen = peticion("GET", "/api/olt/resumen?proyecto_id=1").json()
        assert resumen["onus"] >= 5
        assert resumen["alarmas_activas"] >= 1
    finally:
        peticion("DELETE", f"/api/elementos/{olt_id}")
        # Las tablas OLT deben limpiarse con el elemento.
        assert peticion("GET", f"/api/olt/elementos/{olt_id}/onus").json() == []


def test_adaptador_no_configurado():
    olt_id = _crear_olt()
    try:
        res = peticion("POST", f"/api/olt/elementos/{olt_id}/sincronizar", json={
            "adaptador": "huawei",
        })
        assert res.status_code == 400
        assert "adaptador" in res.json()["detail"].lower()
    finally:
        peticion("DELETE", f"/api/elementos/{olt_id}")

def test_baja_de_onu():
    olt_id = _crear_olt()
    try:
        peticion("POST", f"/api/olt/elementos/{olt_id}/sincronizar", json={
            "adaptador": "simulado", "config": {"onus": 2},
        })
        onus = peticion("GET", f"/api/olt/elementos/{olt_id}/onus").json()
        assert len(onus) == 2
        res = peticion("DELETE", f"/api/olt/elementos/{olt_id}/onus/{onus[0]['id']}")
        assert res.status_code == 200, res.text
        restantes = peticion("GET", f"/api/olt/elementos/{olt_id}/onus").json()
        assert len(restantes) == 1
    finally:
        peticion("DELETE", f"/api/elementos/{olt_id}")


def test_adaptador_http_generico():
    import httpx
    from app.domain.olt_adapter import HttpOltAdapter

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/onus"):
            return httpx.Response(200, json={"onus": [
                {"serial_number": "HTTP-1", "mac_address": "AA:BB:CC:00:00:01",
                 "model": "HG8245H", "status": "ACTIVO", "rx_power": -19.2, "pon_port": "PON 1"},
            ]})
        return httpx.Response(200, json=[{"type": "LOS", "severity": "CRITICA",
                                          "message": "Sin señal"}])

    adapter = HttpOltAdapter(transport=httpx.MockTransport(handler))
    snap = adapter.sincronizar(None, {"base_url": "http://olt.local", "token": "x"})
    assert len(snap.onus) == 1
    assert snap.onus[0]["serial"] == "HTTP-1"
    assert snap.onus[0]["potencia_dbm"] == -19.2
    assert snap.onus[0]["estado"] == "activo"
    assert snap.alarmas[0]["severidad"] == "critica"
