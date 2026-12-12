# Panel de empresas (tenants) — Fase E

> **Fecha:** 2026-12-12
> **Objetivo:** gestionar las empresas de la plataforma desde la UI, con
> aislamiento: solo el administrador de la empresa base puede hacerlo.

## Backend

- Modelo `Tenant` (`tenants`: id, nombre, activo, creado_en).
- Migración `0016_tenants`: crea la tabla, siembra “Empresa principal” (id 1) y
  crea una empresa por cada `tenant_id` ya usado en proyectos/usuarios.
- API `/api/tenants` (solo admin con `tenant_id == 1`):
  - `GET` lista;
  - `POST` crea (nombre único);
  - `PATCH` renombra o activa/desactiva (la empresa 1 no se puede desactivar).
- Un admin de otra empresa recibe 403.

## UI

`UserAdminIsland` añade la sección **Empresas (multiempresa)**:
- solo aparece si `GET /api/tenants` responde 200;
- lista id, nombre y estado;
- formulario para crear;
- botón Activar/Desactivar (bloqueado para la empresa 1).

## Verificación

`backend/tests/unit/test_tenants.py`:

```text
admin plataforma: GET 200, POST crea, PATCH renombra/desactiva
admin tenant 2:   GET 403
empresa 1:        no se puede desactivar (400)
```

E2E `verificar_rol_ui.py`:

```text
Panel de empresas: visible=1, creada=1
```

Captura: `docs/depuracion/permisos_faseC/03_panel_empresas.png`

## Pendiente

- Asignar empresa/proyecto al crear usuarios desde la UI (el backend ya toma el
  tenant del admin que crea).
- Replicar `tenant_id` directo en el resto de tablas hijas del motor.
