# Rendimiento y limpieza segura (Fase E)

> **Fecha:** 2026-12-12
> **Objetivo:** consultas más rápidas, cabeceras de seguridad y una auditoría
> no destructiva de datos de prueba.

## Índices (migración `0020`)

Compuestos para los filtros reales:

- `ftth_elementos (tenant_id, proyecto_id)` y `(proyecto_id, categoria)`, `tipo_id`.
- `ftth_tipos / etiquetas / colores / clientes (tenant_id, proyecto_id)`.
- `ftth_ordenes_trabajo (tenant_id, proyecto_id, estado)`.
- `ftth_olt_onus (tenant_id, elemento_id)`.
- `auditoria (tenant_id, creado_en)` y `(entidad, entidad_id)`.
- `webhook_eventos (estado, id)` y `(tenant_id, estado)`.
- `api_keys (tenant_id, activo)`.

Test: `backend/tests/unit/test_indices.py` verifica que existan tras migrar.

## Cabeceras de seguridad

`ContextoMiddleware` añade:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` sin cámara/micrófono/geolocalización
- `Strict-Transport-Security` solo en HTTPS fuera de localhost

## Auditoría de datos de prueba

`backend/scripts/auditar_datos_prueba.py` (solo lectura):

```powershell
cd backend
python scripts/auditar_datos_prueba.py          # resumen
python scripts/auditar_datos_prueba.py --json   # para automatizar
```

Lista candidatos con `TEST/E2E/PRUEBA/DEMO/DEBUG` en usuarios, tipos y
elementos, y bases sintéticas en `data/`. **No borra nada**: la limpieza se hace
desde la UI o con respaldo previo.

## Entorno de producción

`.env.example` documenta las variables obligatorias: `DATABASE_URL`,
`AUTH_ENABLED`, `AUTH_SECRET`, `CORS_ORIGINS`, auditoría y webhooks.

## Verificación

```text
pytest backend/tests/unit/test_robustez.py   → cabeceras + request_id + ready
pytest backend/tests/unit/test_indices.py    → índices compuestos
pytest suite completa                        → exit 0
```

## Pendiente

- PostGIS y análisis `EXPLAIN` con datos reales.
- Paginación de elementos por viewport y tiles vectoriales.
