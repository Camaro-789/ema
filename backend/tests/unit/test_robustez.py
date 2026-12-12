"""Robustez HTTP: request_id, readiness y 404 de API (Fase E)."""
import asyncio

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_request_id_en_todas_las_respuestas():
    res = peticion("GET", "/api/health")
    assert res.status_code == 200
    assert res.headers.get("X-Request-ID")
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "SAMEORIGIN"

    res = peticion("GET", "/api/health", headers={"X-Request-ID": "prueba-123"})
    assert res.headers.get("X-Request-ID") == "prueba-123"


def test_readiness_consulta_la_base():
    res = peticion("GET", "/api/ready")
    assert res.status_code == 200
    assert res.json()["status"] == "ready"


def test_api_desconocida_devuelve_404_con_request_id():
    res = peticion("GET", "/api/no-existe")
    assert res.status_code == 404
    datos = res.json()
    assert datos.get("request_id")
    assert res.headers.get("X-Request-ID")


def test_metricas_json_y_prometheus():
    res = peticion("GET", "/api/metrics")
    assert res.status_code == 200
    datos = res.json()
    assert "requests" in datos and "by_status" in datos

    res = peticion("GET", "/api/metrics?formato=prometheus")
    assert res.status_code == 200
    assert "fibermap_requests_total" in res.text


def test_rate_limit_opcional(monkeypatch):
    import uuid

    monkeypatch.setenv("RATE_LIMIT_RPM", "2")
    identidad = f"Bearer prueba-{uuid.uuid4().hex}"
    headers = {"Authorization": identidad}

    assert peticion("GET", "/api/config/flags", headers=headers).status_code == 200
    assert peticion("GET", "/api/config/flags", headers=headers).status_code == 200
    res = peticion("GET", "/api/config/flags", headers=headers)
    assert res.status_code == 429
    assert res.json().get("request_id")
    assert res.headers.get("Retry-After") == "60"
