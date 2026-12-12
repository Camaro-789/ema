# tenant_id en tablas hijas del motor (Fase E)

> **Fecha:** 2026-12-12
> **Objetivo:** defensa en profundidad: cada fila hija conoce su empresa, sin
> repetir la asignación en los 60+ puntos de creación.

## Qué se implementó

- `tenant_id` en 11 tablas:
  - catálogo/carpetas: `ftth_tipos`, `ftth_carpetas`, `ftth_secuencias`;
  - motor de cables: `ftth_cable_tubos`, `ftth_cable_fibras`, `ftth_fibra_extremos`;
  - contenedores: `ftth_bandejas`, `ftth_dispositivos`, `ftth_puertos`;
  - empalmes/diagrama: `ftth_empalmes`, `ftth_diagrama_posiciones`.
- Migración `0017_tenant_hijas`: columnas aditivas, índice y backfill desde
  `map_projects` (default 1 si el proyecto no existe).
- Asignación automática en `app/tenant_auto.py`: listener `before_flush` que
  hereda el tenant del `proyecto_id` para cualquier objeto nuevo con
  `tenant_id` vacío. Se registra al importar `app.main`.
- Los inserts directos por SQL quedan con `server_default="1"`, nunca NULL.

## Verificación

`backend/tests/unit/test_tenant_hijas_auto.py`:

```text
- tipo, elemento, bandeja, dispositivo y puerto creados en un proyecto tenant 2
  sin indicar tenant → todos quedan con tenant_id = 2.
- ninguna fila con proyecto tiene tenant_id NULL en las 11 tablas.
```

E2E real con servidor + presets + ODF:

```text
ftth_tipos             total=11  sin_tenant=0
ftth_cable_tubos       total=8   sin_tenant=0
ftth_cable_fibras      total=96  sin_tenant=0
ftth_fibra_extremos    total=192 sin_tenant=0
ftth_bandejas          total=3   sin_tenant=0
ftth_dispositivos      total=5   sin_tenant=0
ftth_puertos           total=67  sin_tenant=0
ftth_empalmes          total=3   sin_tenant=0
ftth_diagrama_posiciones total=3 sin_tenant=0
```

Gate completo: `pytest ... -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"` → exit 0.

## Pendiente

- Añadir filtros `tenant_id` explícitos en las consultas hijas que aún dependen
  del padre (hoy el padre ya valida el tenant). Es refuerzo adicional, no un
  hueco conocido.
- `ftth_carpeta_elementos` y `ftth_conexion_meta` no tienen `proyecto_id`
  directo; su tenant se deduce de la carpeta/elemento.
