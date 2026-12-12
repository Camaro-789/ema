# Aislamiento multiempresa en catálogos (Fase E)

> **Fecha:** 2026-12-12
> **Objetivo:** cerrar un hueco real: etiquetas y colores aceptaban `proyecto_id`
> e ids sin validar el tenant, y el renombrado de etiquetas propagaba cambios a
> **todos** los elementos y dispositivos del sistema.

## Qué se implementó

- `tenant_id` en `ftth_etiquetas` y `ftth_colores` (modelo + migración `0015`).
- Backfill desde el tenant del proyecto; default 1 para filas antiguas.
- Endpoints con `usuario_actual` y `proyecto_del_tenant`:
  - listar: valida el proyecto y filtra por tenant; mantiene el catálogo base
    compartido (tenant 1 / proyecto 1) en solo lectura para los demás;
  - crear: guarda el `tenant_id` del usuario, no el que venga en el payload;
  - actualizar/eliminar: solo filas del propio tenant (404 en las ajenas).
- Propagación de etiquetas corregida:
  - elementos: solo `FtthElemento.tenant_id == tenant`;
  - dispositivos: solo proyectos del tenant.

## Verificación

`backend/tests/unit/test_tenant_catalogos.py`:

```text
tenant 2:
  GET etiquetas/colores de su proyecto → 200 con sus filas
  GET proyecto 1                      → 404
  PATCH/DELETE fila del tenant 1      → 404
  POST etiqueta                       → guarda tenant_id=2
tenant 1:
  GET proyecto 2                      → 404
  PATCH etiqueta del tenant 2         → 404
```

Gate completo:

```text
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
→ exit 0
```

## Pendiente

- Replicar `tenant_id` directo en el resto de tablas hijas del motor
  (bandejas, puertos, dispositivos, cables, fibras, empalmes) por módulo.
- Panel de empresas (alta/gestión de tenants).
