"""Resetea (o crea) la contraseña de un usuario administrador.

Uso seguro:
    cd backend
    python scripts/reset_admin_password.py --username admin

Si no pasas --password, la pide por consola sin mostrarla.

Este script SÍ escribe en la base configurada por DATABASE_URL. Por defecto es
`backend/tachira_maps.db` (la base real de desarrollo). Úsalo a conciencia.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BASE)

from app.auth import hash_password, registrar_auditoria  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models.auth import Usuario  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Resetear contraseña de un administrador")
    parser.add_argument("--username", default="admin", help="Usuario a resetear (default: admin)")
    parser.add_argument("--password", default=None, help="Contraseña nueva (si se omite, se pide)")
    parser.add_argument("--nombre", default="Administrador", help="Nombre visible")
    args = parser.parse_args()

    password = args.password or getpass.getpass("Contraseña nueva: ")
    if len(password) < 8:
        print("La contraseña debe tener al menos 8 caracteres.", file=sys.stderr)
        return 2

    Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        usuario = db.query(Usuario).filter(Usuario.username == args.username).first()
        if usuario:
            usuario.password_hash = hash_password(password)
            usuario.rol = "admin"
            usuario.activo = True
            accion = "reset_password_admin"
        else:
            usuario = Usuario(
                tenant_id=1,
                username=args.username,
                nombre=args.nombre,
                password_hash=hash_password(password),
                rol="admin",
                activo=True,
            )
            db.add(usuario)
            accion = "crear_admin"

        registrar_auditoria(
            db,
            accion=accion,
            usuario_nombre="cli",
            entidad="usuarios",
            entidad_id=args.username,
            metodo="CLI",
            ruta="scripts/reset_admin_password.py",
            estado=200,
            detalle={"username": args.username},
        )
        db.commit()

    print(f"OK: usuario '{args.username}' con rol admin y contraseña actualizada.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
