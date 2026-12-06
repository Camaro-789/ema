"""Pruebas de clientes, contratos y ONT/ONU (Fase 2)."""
import asyncio
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Auditoria, Usuario
from app.models.crm import Cliente, Contrato, Ont


def peticion(metodo: str, ruta: str, **kwargs):
    async def _hacer():
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://prueba") as cliente:
            return await cliente.request(metodo, ruta, **kwargs)
    return asyncio.run(_hacer())


def test_crud_cliente_contrato_y_ont():
    sufijo = uuid.uuid4().hex[:8]
    cliente_id = None
    try:
        # Crear
        res = peticion("POST", "/api/clientes", json={
            "proyecto_id": 1,
            "nombre": f"Cliente Prueba {sufijo}",
            "documento": f"V-{sufijo}",
            "telefono": "0414-0000000",
            "email": f"{sufijo}@example.test",
            "direccion": "Calle Prueba 123",
            "lat": 7.77,
            "lon": -72.22,
            "estado": "activo",
            "notas": "Creado por test",
        })
        assert res.status_code == 200, res.text
        cliente = res.json()
        cliente_id = cliente["id"]
        assert cliente["codigo"].startswith("CL-")
        assert cliente["nombre"].startswith("Cliente Prueba")

        # Listar / buscar
        res = peticion("GET", f"/api/clientes?proyecto_id=1&q={sufijo}")
        assert res.status_code == 200
        assert any(c["id"] == cliente_id for c in res.json())

        # Ficha
        res = peticion("GET", f"/api/clientes/{cliente_id}")
        assert res.status_code == 200
        ficha = res.json()
        assert ficha["contratos"] == []
        assert ficha["onts"] == []

        # Actualizar
        res = peticion("PATCH", f"/api/clientes/{cliente_id}", json={
            "estado": "suspendido",
            "telefono": "0414-1111111",
        })
        assert res.status_code == 200
        assert res.json()["estado"] == "suspendido"
        assert res.json()["telefono"] == "0414-1111111"

        # Contrato
        res = peticion("POST", f"/api/clientes/{cliente_id}/contratos", json={
            "plan": "Fibra 300 Mbps",
            "estado": "activo",
            "precio": 25.0,
            "moneda": "USD",
            "fecha_alta": "2026-12-01",
        })
        assert res.status_code == 200, res.text
        contrato = res.json()
        assert contrato["plan"] == "Fibra 300 Mbps"
        assert contrato["precio"] == 25.0

        res = peticion("PATCH", f"/api/clientes/{cliente_id}/contratos/{contrato['id']}", json={
            "estado": "suspendido",
        })
        assert res.status_code == 200
        assert res.json()["estado"] == "suspendido"

        res = peticion("GET", f"/api/clientes/{cliente_id}/contratos")
        assert res.status_code == 200
        assert len(res.json()) == 1

        # ONT
        serie = f"ONT{sufijo}"
        mac = f"AA:BB:CC:{sufijo[:2]}:{sufijo[2:4]}:{sufijo[4:6]}"
        res = peticion("POST", f"/api/clientes/{cliente_id}/onts", json={
            "serie": serie,
            "modelo": "HG8245H",
            "mac": mac,
            "estado": "instalada",
            "potencia_dbm": -19.5,
        })
        assert res.status_code == 200, res.text
        ont = res.json()
        assert ont["serie"] == serie
        assert ont["mac"] == mac

        res = peticion("PATCH", f"/api/clientes/{cliente_id}/onts/{ont['id']}", json={
            "estado": "falla",
            "potencia_dbm": -27.1,
        })
        assert res.status_code == 200
        assert res.json()["estado"] == "falla"

        res = peticion("GET", f"/api/clientes/{cliente_id}/onts")
        assert res.status_code == 200
        assert len(res.json()) == 1

        # Ficha con relaciones
        res = peticion("GET", f"/api/clientes/{cliente_id}")
        ficha = res.json()
        assert len(ficha["contratos"]) == 1
        assert len(ficha["onts"]) == 1

        # Eliminar cliente y comprobar cascada
        res = peticion("DELETE", f"/api/clientes/{cliente_id}")
        assert res.status_code == 200
        with SessionLocal() as db:
            assert db.query(Cliente).filter(Cliente.id == cliente_id).first() is None
            assert db.query(Contrato).filter(Contrato.cliente_id == cliente_id).count() == 0
            assert db.query(Ont).filter(Ont.cliente_id == cliente_id).count() == 0
        cliente_id = None
    finally:
        if cliente_id:
            peticion("DELETE", f"/api/clientes/{cliente_id}")


def test_estado_invalido_y_codigo_duplicado():
    sufijo = uuid.uuid4().hex[:8]
    codigo = f"TEST-{sufijo}"
    res = peticion("POST", "/api/clientes", json={
        "proyecto_id": 1,
        "nombre": f"Cliente Dup {sufijo}",
        "codigo": codigo,
    })
    assert res.status_code == 200, res.text
    cliente_id = res.json()["id"]
    try:
        repetido = peticion("POST", "/api/clientes", json={
            "proyecto_id": 1,
            "nombre": f"Cliente Dup 2 {sufijo}",
            "codigo": codigo,
        })
        assert repetido.status_code == 409

        invalido = peticion("PATCH", f"/api/clientes/{cliente_id}", json={
            "estado": "no-existe",
        })
        assert invalido.status_code == 400
    finally:
        peticion("DELETE", f"/api/clientes/{cliente_id}")


def test_rol_lectura_no_puede_crear_cliente(monkeypatch):
    monkeypatch.setattr(config, "AUTH_ENABLED", True)
    monkeypatch.setattr(config, "AUDITORIA_ENABLED", False)

    username = f"lectura_{uuid.uuid4().hex[:8]}"
    password = "secreto123"
    with SessionLocal() as db:
        usuario = Usuario(
            tenant_id=1,
            username=username,
            password_hash=hash_password(password),
            rol="lectura",
            activo=True,
        )
        db.add(usuario)
        db.commit()
        db.refresh(usuario)
        usuario_id = int(usuario.id)

    try:
        login = peticion("POST", "/api/auth/login",
                         json={"username": username, "password": password})
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # Puede leer.
        res = peticion("GET", "/api/clientes?proyecto_id=1", headers=headers)
        assert res.status_code == 200

        # No puede escribir.
        res = peticion("POST", "/api/clientes", headers=headers, json={
            "proyecto_id": 1,
            "nombre": "No debería crearse",
        })
        assert res.status_code == 403
    finally:
        with SessionLocal() as db:
            db.query(Usuario).filter(Usuario.id == usuario_id).delete()
            db.query(Auditoria).filter(Auditoria.usuario_id == usuario_id).delete()
            db.commit()
