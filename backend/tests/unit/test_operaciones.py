"""Operaciones de campo: cuadrillas, órdenes, checklist y evidencias (Fase C)."""
import asyncio
import os

import httpx

from app.main import app


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_flujo_completo_de_orden():
    res = peticion("POST", "/api/operaciones/cuadrillas", json={
        "proyecto_id": 1, "nombre": "Cuadrilla Prueba", "lider": "Ana",
        "integrantes": ["Ana", "Luis"], "telefono": "0414-0000000",
    })
    assert res.status_code == 200, res.text
    cuadrilla = res.json()
    assert cuadrilla["integrantes"] == ["Ana", "Luis"]

    res = peticion("POST", "/api/operaciones/ordenes", json={
        "proyecto_id": 1, "titulo": "Instalar cliente prueba", "tipo": "instalacion",
        "prioridad": "alta", "cuadrilla_id": cuadrilla["id"], "sla_horas": 8,
        "checklist": [{"texto": "Verificar puerto"}, {"texto": "Conectar ONT"}],
    })
    assert res.status_code == 200, res.text
    orden = res.json()
    assert orden["estado"] == "asignada"
    assert orden["codigo"].startswith("OT-1-")
    assert len(orden["checklist"]) == 2
    assert orden["sla_vencida"] is False

    res = peticion("PUT", f"/api/operaciones/ordenes/{orden['id']}/checklist", json={
        "items": [{"texto": "Verificar puerto", "hecho": True},
                  {"texto": "Conectar ONT", "hecho": True}],
    })
    assert res.status_code == 200
    assert all(x["hecho"] for x in res.json()["checklist"])

    res = peticion("POST", f"/api/operaciones/ordenes/{orden['id']}/estado", json={"estado": "en_curso"})
    assert res.status_code == 200, res.text
    assert res.json()["fecha_inicio"]

    res = peticion("POST", f"/api/operaciones/ordenes/{orden['id']}/estado", json={"estado": "completada"})
    assert res.status_code == 200, res.text
    assert res.json()["fecha_cierre"]

    res = peticion("POST", f"/api/operaciones/ordenes/{orden['id']}/estado", json={"estado": "en_curso"})
    assert res.status_code == 400  # una orden cerrada no reabre

    res = peticion("GET", "/api/operaciones/resumen?proyecto_id=1")
    assert res.status_code == 200, res.text
    resumen = res.json()
    assert resumen["total"] >= 1
    assert resumen["por_estado"]["completada"] >= 1

    peticion("DELETE", f"/api/operaciones/ordenes/{orden['id']}")
    peticion("DELETE", f"/api/operaciones/cuadrillas/{cuadrilla['id']}")


def test_evidencia_fotografica():
    res = peticion("POST", "/api/operaciones/ordenes", json={
        "proyecto_id": 1, "titulo": "Orden con evidencia", "prioridad": "media",
    })
    orden = res.json()
    res = peticion(
        "POST", f"/api/operaciones/ordenes/{orden['id']}/evidencias",
        files={"archivo": ("foto.png", b"\x89PNG\r\n\x1a\nprueba", "image/png")},
    )
    assert res.status_code == 200, res.text
    evidencias = res.json()["evidencias"]
    assert len(evidencias) == 1
    archivo = evidencias[0]["archivo"]
    res = peticion("GET", f"/api/operaciones/ordenes/{orden['id']}/evidencias/{archivo}")
    assert res.status_code == 200
    assert res.content.startswith(b"\x89PNG")

    peticion("DELETE", f"/api/operaciones/ordenes/{orden['id']}")
    # limpiar el archivo de prueba (la orden ya no existe).
    ruta = os.path.join("data", "evidencias", str(orden["id"]), archivo)
    if os.path.exists(ruta):
        os.remove(ruta)


def test_transicion_invalida_sin_cuadrilla():
    res = peticion("POST", "/api/operaciones/ordenes", json={
        "proyecto_id": 1, "titulo": "Sin cuadrilla", "prioridad": "baja",
    })
    orden = res.json()
    res = peticion("POST", f"/api/operaciones/ordenes/{orden['id']}/estado", json={"estado": "en_curso"})
    assert res.status_code == 400
    peticion("DELETE", f"/api/operaciones/ordenes/{orden['id']}")

def test_firma_digital_de_orden():
    res = peticion("POST", "/api/operaciones/ordenes", json={
        "proyecto_id": 1, "titulo": "Orden con firma", "prioridad": "media",
    })
    orden = res.json()
    res = peticion("POST", f"/api/operaciones/ordenes/{orden['id']}/firma", json={
        "firma": "data:image/png;base64,AAAA", "nombre": "Cliente Prueba",
    })
    assert res.status_code == 200, res.text
    assert res.json()["firma"].startswith("data:image/png")
    assert "Firmado por: Cliente Prueba" in (res.json()["notas"] or "")

    res = peticion("POST", f"/api/operaciones/ordenes/{orden['id']}/firma", json={
        "firma": "no-es-imagen",
    })
    assert res.status_code == 400
    peticion("DELETE", f"/api/operaciones/ordenes/{orden['id']}")

def test_paginacion_de_ordenes():
    ids = []
    for i in range(3):
        res = peticion("POST", "/api/operaciones/ordenes", json={
            "proyecto_id": 1, "titulo": f"Paginada {i}", "prioridad": "baja",
        })
        ids.append(res.json()["id"])
    res = peticion("GET", "/api/operaciones/ordenes?proyecto_id=1&limite=2&offset=0")
    assert res.status_code == 200
    assert len(res.json()) <= 2
    res = peticion("GET", "/api/operaciones/ordenes?proyecto_id=1&limite=2&offset=2")
    assert res.status_code == 200
    for i in ids:
        peticion("DELETE", f"/api/operaciones/ordenes/{i}")
