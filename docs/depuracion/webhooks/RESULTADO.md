# Webhooks salientes (Fase E / integraciones)

> **Fecha:** 2026-12-12
> **Objetivo:** notificar a sistemas externos los cambios de red, por empresa,
> con cola persistente y firma HMAC.

## Qué se implementó

- Tablas (migración `0019`):
  - `webhooks`: empresa, nombre, URL, secreto, eventos, activo.
  - `webhook_eventos`: outbox con payload, estado, intentos y error.
- `app/domain/webhooks.py`:
  - `encolar_evento(...)`: crea una entrega por webhook suscrito dentro de la
    misma transacción de la mutación;
  - `procesar_pendientes(...)`: POST con timeout, firma
    `X-FiberMap-Signature` (HMAC-SHA256) y cabeceras `X-FiberMap-Event` /
    `X-FiberMap-Delivery`;
  - `reintentar_errores(...)` para el cron.
- Eventos: `elemento.creado`, `elemento.actualizado`, `elemento.eliminado`,
  `orden.estado`.
- Integración en `ftth_elementos.py` (alta, edición y borrado).
- API `/api/webhooks` (admin):
  - `GET` lista; `POST` crea y devuelve el secreto una vez;
  - `DELETE` elimina;
  - `GET /entregas` últimas entregas;
  - `POST /procesar` fuerza el envío.
- CLI: `backend/scripts/procesar_webhooks.py [--reintentar]`.

No se dispara red en cada request: el envío lo hace el cron/CLI.

## Verificación

`backend/tests/unit/test_webhooks.py`:

```text
crear webhook → secreto devuelto, lista sin secreto
encolar evento suscrito → 1 entrega
evento no suscrito / otra empresa → 0
procesar con httpx simulado → enviado, firma HMAC válida
entregas → estado enviado
```

Gate completo: `pytest ... -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"` → exit 0.

## Operación

```powershell
cd backend
python scripts/procesar_webhooks.py --limite 100 --reintentar
```

Programar en el cron del despliegue cada 1–5 minutos. El receptor debe validar la
firma HMAC con el secreto entregado al crear el webhook.

## Pendiente

- Suscripción de eventos de órdenes (el evento existe; falta encolarlo al cambiar
  estado).
- Reintentos con backoff y alertas cuando una entrega falla repetidamente.
