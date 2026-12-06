"""Pruebas de clientes, contratos y ONT/ONU (Fase 2)."""
import asyncio
import uuid

import httpx

from app import config
from app.auth import hash_password
from app.database import SessionLocal
from app.main import app
from app.models.auth import Auditoria, Usuario
from app.models.crm import Cliente, ClientePuerto, Contrato, Ont
from app.models.ftth_logica import FtthPuerto
from app.models.ftth_models import FtthElemento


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


def _puerto_libre_de_cto():
    with SessionLocal() as db:
        fila = (
            db.query(FtthPuerto, FtthElemento)
            .join(FtthElemento, FtthPuerto.elemento_id == FtthElemento.id)
            .filter(
                FtthElemento.categoria.in_(("cajanap", "armario", "manga", "splitter")),
                FtthElemento.lat.isnot(None),
                FtthElemento.lon.isnot(None),
                FtthPuerto.direccion.in_(("OUT", "BIDI")),
                FtthPuerto.estado == "libre",
            )
            .first()
        )
        assert fila is not None, "la base sintética debería tener un puerto OUT libre"
        puerto, elemento = fila
        return int(elemento.id), int(puerto.id), elemento.lat, elemento.lon


def test_asignar_reservar_liberar_puerto():
    elemento_id, puerto_id, lat, lon = _puerto_libre_de_cto()
    sufijo = uuid.uuid4().hex[:8]
    cliente_id = None
    try:
        res = peticion("POST", "/api/clientes", json={
            "proyecto_id": 1,
            "nombre": f"Cliente Puerto {sufijo}",
            "lat": lat or 7.766,
            "lon": lon or -72.225,
        })
        assert res.status_code == 200, res.text
        cliente_id = res.json()["id"]

        # Asignación activa
        res = peticion("POST", f"/api/clientes/{cliente_id}/puertos", json={
            "elemento_id": elemento_id,
            "puerto_id": puerto_id,
            "estado": "activa",
        })
        assert res.status_code == 200, res.text
        asignacion = res.json()
        assert asignacion["estado"] == "activa"
        assert asignacion["puerto"]["id"] == puerto_id

        with SessionLocal() as db:
            assert db.query(FtthPuerto).filter(FtthPuerto.id == puerto_id).first().estado == "ocupado"

        # No se puede duplicar
        res = peticion("POST", f"/api/clientes/{cliente_id}/puertos", json={
            "elemento_id": elemento_id,
            "puerto_id": puerto_id,
            "estado": "activa",
        })
        assert res.status_code == 409

        # Listar
        res = peticion("GET", f"/api/clientes/{cliente_id}/puertos")
        assert res.status_code == 200
        assert len(res.json()) == 1

        # Liberar
        res = peticion("POST", f"/api/clientes/{cliente_id}/puertos/{asignacion['id']}/liberar")
        assert res.status_code == 200
        assert res.json()["estado"] == "liberada"
        with SessionLocal() as db:
            assert db.query(FtthPuerto).filter(FtthPuerto.id == puerto_id).first().estado == "libre"

        # Reservar
        res = peticion("POST", f"/api/clientes/{cliente_id}/puertos", json={
            "elemento_id": elemento_id,
            "puerto_id": puerto_id,
            "estado": "reservada",
        })
        assert res.status_code == 200, res.text
        reserva = res.json()
        assert reserva["estado"] == "reservada"
        with SessionLocal() as db:
            assert db.query(FtthPuerto).filter(FtthPuerto.id == puerto_id).first().estado == "reservado"

        # Convertir reserva en activa
        res = peticion("PATCH", f"/api/clientes/{cliente_id}/puertos/{reserva['id']}", json={
            "estado": "activa",
        })
        assert res.status_code == 200, res.text
        assert res.json()["estado"] == "activa"
        with SessionLocal() as db:
            assert db.query(FtthPuerto).filter(FtthPuerto.id == puerto_id).first().estado == "ocupado"

        # Viabilidad: debe encontrar el CTO del puerto
        res = peticion("GET", f"/api/clientes/viabilidad?proyecto_id=1&lat={lat or 7.766}&lon={lon or -72.225}&radio_m=100000")
        assert res.status_code == 200
        assert any(item["id"] == elemento_id for item in res.json())

        # Liberar al final
        res = peticion("POST", f"/api/clientes/{cliente_id}/puertos/{reserva['id']}/liberar")
        assert res.status_code == 200
    finally:
        if cliente_id:
            peticion("DELETE", f"/api/clientes/{cliente_id}")
        with SessionLocal() as db:
            puerto = db.query(FtthPuerto).filter(FtthPuerto.id == puerto_id).first()
            if puerto:
                puerto.estado = "libre"
            db.query(ClientePuerto).filter(ClientePuerto.puerto_id == puerto_id).delete()
            db.commit()
