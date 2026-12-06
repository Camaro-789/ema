# Fase 1 — Identidad, roles y auditoría

## Decisiones tomadas

- **Auth propio con stdlib**: `hashlib.scrypt` para contraseñas y token firmado
  con HMAC-SHA256. Sin dependencias nuevas en runtime.
- **Una sola empresa por ahora**, con `tenant_id` preparado en `usuarios` y
  `auditoria`. La separación completa por tenant se hará cuando el producto sea
  SaaS multiempresa.
- **Roles**: `admin`, `ingeniero`, `tecnico`, `supervisor`, `lectura`.
- **Auditoría global** de escrituras vía middleware, más eventos explícitos de
  login, logout, cambio de contraseña y CRUD de usuarios.

## Backend

- `usuarios`: cuenta, email, nombre, hash scrypt, rol, activo, último acceso.
- `auditoria`: usuario, acción, entidad, entidad_id, método, ruta, estado, IP,
  detalle y fecha.
- `POST /api/auth/login` → `{ access_token, token_type, usuario }`.
- `GET /api/auth/me`.
- `POST /api/auth/logout`.
- `POST /api/auth/change-password`.
- `GET/POST/PATCH/DELETE /api/auth/usuarios` (solo admin).
- `GET /api/auditoria` (solo admin).
- `GET /api/elementos/{id}/historial`: ahora lee auditoría real. Si no hay
  eventos, devuelve lista vacía; el frontend ya no inventa registros.
- Todas las rutas de negocio requieren token salvo `/api/auth/*`,
  `/api/config/flags`, `/api/config/reglas`, `/api/health` y estáticos.

## Frontend

- `frontend/js/auth-client.js`: guarda el token, inyecta
  `Authorization: Bearer` en `/api/` y avisa cuando hace falta login.
- `AuthIsland`: pantalla de acceso.
- `AuthUserIsland`: menú de usuario en la barra superior (cambiar contraseña,
  usuarios/roles, cerrar sesión).
- `UserAdminIsland`: alta, rol, activación, reseteo de contraseña y baja.
- El historial del inspector de splitter ya no rellena datos falsos.

## Variables nuevas

```env
AUTH_ENABLED=1
AUTH_SECRET=cambia-esto-en-produccion
AUTH_TOKEN_TTL_MIN=720
AUDITORIA_ENABLED=1
ADMIN_USERNAME=admin
ADMIN_PASSWORD=una-clave-larga
ADMIN_EMAIL=admin@midominio.com
```

Si `ADMIN_PASSWORD` no se define y no hay usuarios, el arranque genera una
contraseña temporal y la imprime en consola una sola vez.

## Recuperar el admin

Si no viste la contraseña temporal:

```powershell
cd backend
python scripts/reset_admin_password.py --username admin
```

El script pide la nueva contraseña por consola y **sí escribe** en la base
configurada por `DATABASE_URL`.

## Pendiente para una fase posterior

- Multi-tenant real (filtrar todas las tablas por `tenant_id`).
- Refresh tokens y revocación de sesiones.
- Permisos por proyecto/entidad.
- Fotos reales de campo (hoy `/fotos` devuelve lista vacía).
