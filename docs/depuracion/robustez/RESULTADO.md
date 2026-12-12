# Robustez operativa (Fase E / producción)

> **Fecha:** 2026-12-12
> **Objetivo:** que los fallos sean observables y contenidos, y que los webhooks
> no se conviertan en un vector SSRF.

## Qué se implementó

- Middleware `ContextoMiddleware`:
  - genera/reutiliza `X-Request-ID` en todas las respuestas;
  - loguea método, ruta, estado, duración y rid para `/api/`.
- Manejadores globales:
  - `HTTPException` → mantiene `detail` y añade `request_id`;
  - `RequestValidationError` → 422 con `request_id`;
  - excepción no controlada → 500 genérico + log con traza (sin filtrar al cliente).
- `/api/ready`: comprueba `SELECT 1`; 503 si la BD no responde.
- Las rutas `/api/...` desconocidas ahora devuelven **404 real** con `request_id`
  (antes el catch-all respondía 200).
- Webhooks:
  - validación anti-SSRF (solo http/https, sin credenciales, sin IPs
    privadas/loopback/reservadas; se revalida antes de cada envío);
  - límite de intentos (`WEBHOOK_MAX_INTENTOS`, 5 por defecto) y estado `muerto`
    al agotarlos;
  - `WEBHOOKS_PERMITIR_PRIVADAS=1` para laboratorio.

## Verificación

`backend/tests/unit/test_robustez.py`:

```text
GET /api/health → cabecera X-Request-ID (generada o respetada)
GET /api/ready  → 200 {status: ready}
GET /api/no-existe → 404 con request_id
```

`backend/tests/unit/test_webhooks.py`:

```text
127.0.0.1 / localhost / 10.0.0.5 / ftp / user:pass → rechazadas
http(s) pública → aceptada
fallo de red → error; reintentar → pendiente; intentos agotados → muerto
```

Gate completo: `pytest ... -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"` → exit 0.

## Bug corregido 2026-12-12

- El **Dashboard** reventaba (`number is not iterable`) si un cable tenía
  geometría plana o un tipo distinto de `LineString`. Ahora solo procesa
  `LineString` con coordenadas anidadas y verifica cada par.
- El inspector de fibra llamaba endpoints inexistentes; corregido a
  `/api/tipos/cables`, `/api/cables/{id}/hilos` y `/api/elementos/todos`.

## Pendiente

- Rate limiting y cuotas por empresa (requiere Redis o almacén compartido).
- Métricas Prometheus y tracing OpenTelemetry.
- Backoff exponencial real (hoy reintento manual por cron).
