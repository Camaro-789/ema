"""Identidad, tokens y auditoría (Fase 1).

Sin dependencias externas: usa `hashlib.scrypt` para contraseñas y HMAC-SHA256
para tokens firmados. El token es un JWT-like compacto:

    base64url(payload_json) + "." + base64url(hmac_sha256(payload))

No es un JWT estándar (no lleva header `alg`), pero cumple lo que necesitamos:
firma, expiración y verificación en servidor.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from types import SimpleNamespace
from typing import Any, Optional

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app import config
from app.database import get_db
from app.models.auth import Auditoria, Usuario
from app.models.tenant import ApiKey

# Parámetros de scrypt (16 MB de memoria por hash; suficiente para login).
_SCRYPT_N = 2 ** 14
_SCRYPT_R = 8
_SCRYPT_P = 1
_SCRYPT_DKLEN = 32

ROLES = ("admin", "ingeniero", "tecnico", "supervisor", "lectura")

# Roles con permiso de escritura. `lectura` solo puede consultar.
ROLES_ESCRITURA = ("admin", "ingeniero", "tecnico", "supervisor")

# POST que en realidad son lecturas (exportaciones sin efecto en BD).
POST_LECTURA = ("/api/v1/formats/export/",)


# ── Contraseñas ───────────────────────────────────────────────────────────────

def _b64e(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64d(data: str) -> bytes:
    relleno = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode((data + relleno).encode("ascii"))


def hash_password(password: str) -> str:
    """Devuelve `scrypt$<salt>$<hash>`."""
    if not password:
        raise ValueError("La contraseña no puede estar vacía.")
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
        dklen=_SCRYPT_DKLEN,
    )
    return f"scrypt${_b64e(salt)}${_b64e(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algoritmo, salt_b64, hash_b64 = (stored or "").split("$", 2)
        if algoritmo != "scrypt":
            return False
        salt = _b64d(salt_b64)
        esperado = _b64d(hash_b64)
        calculado = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=_SCRYPT_N,
            r=_SCRYPT_R,
            p=_SCRYPT_P,
            dklen=_SCRYPT_DKLEN,
        )
        return hmac.compare_digest(esperado, calculado)
    except (ValueError, TypeError):
        return False


# ── Tokens ────────────────────────────────────────────────────────────────────

def _firmar(cuerpo: bytes) -> bytes:
    return hmac.new(config.AUTH_SECRET.encode("utf-8"), cuerpo, hashlib.sha256).digest()


def crear_token(usuario: Usuario) -> str:
    ahora = int(time.time())
    payload = {
        "sub": int(usuario.id),
        "username": usuario.username,
        "rol": usuario.rol,
        "tenant_id": int(usuario.tenant_id or 1),
        "iat": ahora,
        "exp": ahora + int(config.AUTH_TOKEN_TTL_MIN * 60),
    }
    cuerpo = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return f"{_b64e(cuerpo)}.{_b64e(_firmar(cuerpo))}"


def decodificar_token(token: str) -> Optional[dict[str, Any]]:
    try:
        cuerpo_b64, firma_b64 = (token or "").split(".", 1)
        cuerpo = _b64d(cuerpo_b64)
        firma = _b64d(firma_b64)
        if not hmac.compare_digest(firma, _firmar(cuerpo)):
            return None
        payload = json.loads(cuerpo.decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except (ValueError, TypeError, json.JSONDecodeError):
        return None


# ── Dependencias de FastAPI ───────────────────────────────────────────────────

def _usuario_desarrollo() -> SimpleNamespace:
    return SimpleNamespace(id=0, username="desarrollo", nombre="Modo desarrollo",
                           rol="admin", tenant_id=1, activo=True)


def _usuario_api(request: Request, clave: str, db: Session):
    """Autentica por `X-API-Key` (hash en BD, rol y empresa de la clave)."""
    digest = hashlib.sha256(clave.encode("utf-8")).hexdigest()
    fila = (
        db.query(ApiKey)
        .filter(ApiKey.hash == digest, ApiKey.activo.is_(True))
        .first()
    )
    if not fila:
        raise HTTPException(status_code=401, detail="API key inválida o desactivada.")

    import datetime as _dt

    fila.ultimo_uso = _dt.datetime.utcnow()
    db.commit()

    usuario = SimpleNamespace(
        id=0,
        username=f"api:{fila.prefijo}",
        nombre=fila.nombre,
        rol=fila.rol,
        tenant_id=int(fila.tenant_id or 1),
        activo=True,
    )
    request.state.usuario = usuario
    request.state.auditoria_usuario = {
        "id": 0,
        "username": usuario.username,
        "tenant_id": usuario.tenant_id,
    }
    return usuario


def usuario_actual(
    request: Request,
    db: Session = Depends(get_db),
):
    """Devuelve el usuario autenticado o 401.

    Acepta `X-API-Key` (API pública) o `Authorization: Bearer`.
    Con `AUTH_ENABLED=0` devuelve un usuario sintético de desarrollo para que
    las pruebas y el trabajo local sigan funcionando sin login.
    """
    clave_api = (request.headers.get("X-API-Key") or "").strip()
    if clave_api:
        return _usuario_api(request, clave_api, db)

    if not config.AUTH_ENABLED:
        usuario = _usuario_desarrollo()
        request.state.usuario = usuario
        request.state.auditoria_usuario = {
            "id": 0,
            "username": usuario.username,
            "tenant_id": 1,
        }
        return usuario

    cabecera = request.headers.get("Authorization", "")
    if not cabecera.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Falta el token de autenticación.")

    payload = decodificar_token(cabecera[7:].strip())
    if not payload:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.")

    usuario = db.query(Usuario).filter(Usuario.id == int(payload["sub"])).first()
    if not usuario or not usuario.activo:
        raise HTTPException(status_code=401, detail="Usuario inexistente o desactivado.")

    request.state.usuario = usuario
    # Copia plana para el middleware: la sesión ya puede estar cerrada cuando
    # éste escribe la auditoría, y no queremos tocar un ORM detached.
    request.state.auditoria_usuario = {
        "id": int(usuario.id),
        "username": usuario.username,
        "tenant_id": int(usuario.tenant_id or 1),
    }
    return usuario


# Alias corto para `dependencies=[Depends(require_user)]`.
require_user = usuario_actual


def require_roles(*roles: str):
    """Dependencia que exige uno de los roles indicados (admin siempre pasa)."""
    permitidos = {r.strip().lower() for r in roles if r}

    def _dep(usuario=Depends(usuario_actual)):
        rol = str(getattr(usuario, "rol", "") or "").lower()
        if rol != "admin" and rol not in permitidos:
            raise HTTPException(status_code=403, detail="No tienes permisos para esta acción.")
        return usuario

    return _dep


def usuario_o_escritura(request: Request, usuario=Depends(usuario_actual)):
    """Autentica siempre; en escrituras exige un rol con permiso.

    Se aplica a nivel de router para no repetir la regla en cada endpoint:
    - GET/HEAD/OPTIONS: cualquier usuario autenticado (incluido `lectura`).
    - POST/PUT/PATCH/DELETE: `admin`, `ingeniero`, `supervisor` o `tecnico`.
    - Los POST de exportación (`POST_LECTURA`) se tratan como lectura.
    """
    metodo = (request.method or "").upper()
    ruta = request.url.path or ""
    if metodo in {"POST", "PUT", "PATCH", "DELETE"} and not ruta.startswith(POST_LECTURA):
        rol = str(getattr(usuario, "rol", "") or "").lower()
        if rol not in ROLES_ESCRITURA:
            raise HTTPException(status_code=403, detail="No tienes permisos para esta acción.")
    return usuario


# ── Auditoría ─────────────────────────────────────────────────────────────────

def ip_de(request: Request) -> Optional[str]:
    if not request:
        return None
    return (request.client.host if request.client else None)


def registrar_auditoria(
    db: Session,
    *,
    accion: str,
    usuario=None,
    usuario_nombre: Optional[str] = None,
    entidad: Optional[str] = None,
    entidad_id: Any = None,
    metodo: Optional[str] = None,
    ruta: Optional[str] = None,
    estado: Optional[int] = None,
    ip: Optional[str] = None,
    detalle: Any = None,
) -> Auditoria:
    """Inserta una fila de auditoría. No hace commit; lo decide el llamador."""
    if isinstance(detalle, (dict, list)):
        detalle_txt = json.dumps(detalle, ensure_ascii=False, default=str)
    else:
        detalle_txt = str(detalle) if detalle is not None else None

    fila = Auditoria(
        tenant_id=int(getattr(usuario, "tenant_id", 1) or 1),
        usuario_id=getattr(usuario, "id", None) if getattr(usuario, "id", 0) else None,
        usuario_nombre=usuario_nombre or getattr(usuario, "username", None),
        accion=accion[:80],
        entidad=(entidad or None),
        entidad_id=str(entidad_id) if entidad_id is not None else None,
        metodo=metodo,
        ruta=(ruta or "")[:300] or None,
        estado=estado,
        ip=ip,
        detalle=detalle_txt,
    )
    db.add(fila)
    return fila


def asegurar_admin(db: Session) -> Optional[Usuario]:
    """Crea el primer admin si no hay usuarios.

    La contraseña sale de `ADMIN_PASSWORD`; si no está definida se genera una
    temporal y se imprime en el arranque una sola vez.
    """
    if not config.AUTH_ENABLED:
        return None
    if db.query(Usuario).count() > 0:
        return None

    username = (os.getenv("ADMIN_USERNAME") or "admin").strip() or "admin"
    password = (os.getenv("ADMIN_PASSWORD") or "").strip()
    generada = False
    if not password:
        password = secrets.token_urlsafe(12)
        generada = True

    admin = Usuario(
        tenant_id=1,
        username=username,
        nombre="Administrador",
        email=(os.getenv("ADMIN_EMAIL") or "").strip() or None,
        password_hash=hash_password(password),
        rol="admin",
        activo=True,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)

    print(f"[auth] Usuario admin creado: {username}", flush=True)
    if generada:
        print(f"[auth] Contraseña temporal (cámbiala al entrar): {password}", flush=True)
    return admin


def advertencia_secreto() -> None:
    if config.AUTH_ENABLED and config.AUTH_SECRET == "dev-secret-change-me":
        print(
            "[auth] AVISO: AUTH_SECRET no está definido. Se usa el secreto de "
            "desarrollo. Define AUTH_SECRET en producción.",
            flush=True,
        )
