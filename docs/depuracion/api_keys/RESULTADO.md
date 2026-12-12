# Claves de API por empresa (Fase E / API pública)

> **Fecha:** 2026-12-12
> **Objetivo:** permitir integraciones sin sesión de navegador, con el mismo
> aislamiento multiempresa y roles del resto del sistema.

## Qué se implementó

- Tabla `api_keys` (migración `0018`): `tenant_id`, nombre, prefijo único,
  hash SHA-256, rol, activo, creado_en, ultimo_uso.
- Autenticación en `usuario_actual`:
  - `X-API-Key: fmk_<prefijo>_<secreto>`;
  - busca por hash activo, actualiza `ultimo_uso` y devuelve un usuario
    sintético con el rol y tenant de la clave;
  - clave inválida/revocada → 401.
- API `/api/api-keys` (admin):
  - `GET` lista las claves de su empresa;
  - `POST` crea y devuelve el texto completo **una sola vez**;
  - `DELETE` revoca;
  - el admin de plataforma (tenant 1) puede crear para otra empresa pasando
    `tenant_id`.
- UI: sección **Claves de API** en “Usuarios y roles”, con aviso de copia única,
  listado, último uso y revocación.

## Verificación

`backend/tests/unit/test_api_keys.py`:

```text
clave lectura: GET 200 · POST 403
clave técnico: POST 200
clave revocada / inexistente: 401
clave de empresa 2: ve su proyecto · proyecto 1 → 404
```

E2E `verificar_rol_ui.py`:

```text
Claves de API: visible=2, creada=1
```

Captura: `docs/depuracion/permisos_faseC/04_claves_api.png`

Gate completo: `pytest ... -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"` → exit 0.

## Pendiente

- Webhooks salientes y claves con permisos por endpoint.
- Rotación automática y expiración opcional de claves.
