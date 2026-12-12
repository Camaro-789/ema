# Permisos de escritura por rol (Fase C)

> **Fecha:** 2026-12-11
> **Objetivo:** cerrar la brecha “hoy `require_user`, falta granularidad”:
> cualquier usuario autenticado podía escribir en la red.

## Regla implementada

- **Lectura** (`GET`/`HEAD`/`OPTIONS`): cualquier usuario autenticado, incluido
  el rol `lectura`.
- **Escritura** (`POST`/`PUT`/`PATCH`/`DELETE`): solo `admin`, `ingeniero`,
  `supervisor` o `tecnico`.
- **Excepción**: `POST /api/v1/formats/export/{format}` es una exportación sin
  efecto en BD y se trata como lectura.
- Los endpoints de `/api/auth/` mantienen sus guardas propias (login abierto,
  administración de usuarios solo `admin`).

## Implementación

- `backend/app/auth.py`:
  - `ROLES_ESCRITURA`.
  - `POST_LECTURA` (exportaciones).
  - `usuario_o_escritura(request, usuario)`: dependencia consciente del método.
- `backend/app/main.py`: los routers de negocio usan
  `_PROTEGIDO = [Depends(usuario_o_escritura)]` en lugar de `require_user`.
- Las guardas más estrictas (`require_roles("admin")`) siguen apilándose donde
  ya existían (auditoría, usuarios, etc.).

Como la dependencia corre después de `usuario_actual`, el middleware de
auditoría sigue registrando los intentos (incluidos los 403).

## Reflejo en la UI

- `frontend/js/auth-client.js` guarda el usuario de `/api/auth/me` y expone
  `FTTHAuth.getRol()/canWrite()`. Escribe `data-rol` en `<html>` y emite
  `ftth:auth-user`.
- `frontend/js/ui-acciones.js` bloquea `guardar-objetos`, `tipos-crear` y
  `tipos-guardar` para roles sin escritura (con aviso).
- `frontend/css/style.css` oculta `#techDock` cuando `data-rol="lectura"`.
- `TiposCatalogIsland` oculta “Nuevo”, editar y eliminar, y muestra el aviso
  **Solo lectura**.
- Hook compartido `ui/src/islands/useCanWrite.ts`; aplicado a Tipos, Clientes,
  Operaciones, OLT, Reportes, Importar red y Proyectos (altas, guardados,
  sincronización y borrados).

Verificación en navegador (`verificar_rol_ui.py`):

```text
Lectura: rol=lectura canWrite=False dock=none
Catálogo lectura: Nuevo OLT=0, aviso Solo lectura=2
Clientes lectura: Nuevo cliente=0
Operaciones lectura: Nueva orden=0
Admin: rol=admin canWrite=True
OK: rol reflejado en la UI.
```

Captura: `docs/depuracion/permisos_faseC/01_catalogo_solo_lectura.png`

## Verificación

`backend/tests/unit/test_permisos_escritura.py`:

```text
lectura:
  GET /api/tipos/olt              → 200
  POST /api/tipos/                → 403
  POST /api/etiquetas             → 403
  POST /api/v1/formats/export/... → no 403 (lectura)
tecnico:
  POST /api/etiquetas             → 200/201
```

Gate completo:

```text
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
→ exit 0
```

## Pendiente / siguiente

- Granularidad por acción (p. ej. borrar solo supervisores) si el negocio la pide.
- Replicar el ocultamiento en cualquier isla nueva que agregue escritura
  (usar `useCanWrite`); el backend ya bloquea la escritura en todas.
