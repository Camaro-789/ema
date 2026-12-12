# API pública — contrato y uso

> **Fecha:** 2026-12-12
> **Base:** `http://<host>:<puerto>` · OpenAPI interactivo en `/docs` y `/openapi.json`.
> **Versión:** 1.0.0.

## 1. Autenticación

- Login: `POST /api/auth/login` con `{username, password}` → `access_token`.
- Enviar en cada petición: `Authorization: Bearer <token>`.
- Token firmado con HMAC; expira según configuración.
- `GET /api/auth/me` devuelve el usuario (incluye `rol` y `tenant_id`).
- Con `AUTH_ENABLED=0` (solo desarrollo) se usa un usuario sintético admin.

## 2. Roles y permisos

| Rol | Lectura | Escritura | Empresas |
|---|---|---|---|
| `admin` | ✅ | ✅ | ✅ solo si `tenant_id = 1` |
| `ingeniero` | ✅ | ✅ | ❌ |
| `supervisor` | ✅ | ✅ | ❌ |
| `tecnico` | ✅ | ✅ | ❌ |
| `lectura` | ✅ | ❌ (403) | ❌ |

- `POST /api/v1/formats/export/{format}` es lectura aunque use POST.
- Los endpoints de `/api/auth/usuarios` y `/api/tenants` exigen `admin`.

## 3. Multiempresa

- Todo proyecto/pertenece a un `tenant_id`.
- Los endpoints que reciben `proyecto_id` validan que el proyecto sea del tenant
  del usuario; si no, responden `404` (no revelan existencia).
- Catálogos base (tenant 1 / proyecto 1) se comparten en solo lectura.
- Etiquetas, colores y tablas hijas del motor guardan `tenant_id` directo.

## 4. Endpoints principales

### Proyectos y mapa
- `GET/POST /api/v1/maps/projects`
- `DELETE /api/v1/maps/projects/{project_id}`
- `GET /api/elementos/todos?proyecto_id=`
- `POST/PUT/DELETE /api/elementos/...`
- `GET /api/export/red?proyecto_id=&formato=geojson|kml|kmz|csv`

### Catálogo
- `GET/POST /api/tipos/{categoria}?proyecto_id=`
- `PUT/DELETE /api/tipos/{tipo_id}`
- `GET/POST/PATCH/DELETE /api/etiquetas`
- `GET/POST/PATCH/DELETE /api/colores`

### Contenedores y capa lógica
- `POST/PATCH/DELETE /api/contenedores/{id}/dispositivos`
- `POST /api/contenedores/{id}/conexiones`
- `POST /api/logica/elementos/{id}/bandejas`
- `PUT /api/logica/fibras/{fibra_id}`
- `POST /api/logica/elementos/{id}/empalmes`

- Clientes / CRM
  - `GET/POST /api/clientes?proyecto_id=`
  - `GET /api/clientes` devuelve `X-Total-Count` para paginar (`limite`/`offset`).
  - `PATCH/DELETE /api/clientes/{cliente_id}`
- Contratos, ONT y puertos: subrutas de `/api/clientes/{id}/...`.

### Operaciones de campo
- `GET/POST /api/operaciones/cuadrillas`
- `GET/POST /api/operaciones/ordenes`
- `POST /api/operaciones/ordenes/{id}/estado`
- `PUT /api/operaciones/ordenes/{id}/checklist`
- `POST /api/operaciones/ordenes/{id}/firma`
- `POST /api/operaciones/ordenes/{id}/evidencias`

### OLT / ONT
- `POST /api/olt/elementos/{id}/sincronizar`
- `POST /api/olt/elementos/{id}/aprovisionar`
- `DELETE /api/olt/elementos/{id}/onus/{onu_id}`
- `POST /api/olt/alarmas/{id}/reconocer`

### Reportes
- `GET /api/reportes/...`
- `POST /api/reportes/programados`
- `POST /api/reportes/programados/{id}/ejecutar`

### Empresas (solo admin plataforma)
- `GET/POST /api/tenants`
- `PATCH /api/tenants/{tenant_id}`

### Salud y configuración
- `GET /api/health`
- `GET /api/ready` (comprueba la base de datos)
- `GET /api/metrics` (`?formato=prometheus`)
- `GET /api/config/flags`
- `GET /api/config/reglas`

Las respuestas incluyen `X-Request-ID`; los errores lo repiten en el cuerpo.
`RATE_LIMIT_RPM` (opcional) limita peticiones por minuto y responde 429.

## 5. Errores

Formato de FastAPI: `{"detail": "mensaje"}`. Si la petición pasó por el
middleware de contexto, incluye `request_id` para correlacionar logs.

| Código | Significado |
|---|---|
| 400 | Validación de negocio (división, cable, ODF, etc.) |
| 401 | Falta token o expiró |
| 403 | Sin permiso para la acción |
| 404 | Recurso inexistente o de otra empresa |
| 409 | Conflicto (nombre duplicado, revisión desactualizada) |
| 422 | Payload inválido (Pydantic) |
| 500 | Error interno (mensaje genérico + request_id) |

## 6. Paginación y filtros

- Listados grandes (operaciones) aceptan `limit`/`offset`.
- Filtros por `proyecto_id`, `categoria`, `estado`, `grupo`, fechas.
- Los listados siempre se limitan al tenant del usuario.

## 7. Versionado y estabilidad

- Contrato OpenAPI con **113 rutas**; hay un test que compara las rutas que llama
  el frontend con las registradas.
- Cambios incompatibles deben ir a `/api/v2/...` o documentarse aquí.
- Las rutas auxiliares de archivos estáticos se declaran con
  `include_in_schema=False`.

## 8. Ejemplo

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"..."}' | jq -r .access_token)

curl -s "http://127.0.0.1:8000/api/elementos/todos?proyecto_id=1" \
  -H "Authorization: Bearer $TOKEN"
```

## 9. Claves de API (sin sesión)

- Crear/listar/revocar: `GET|POST /api/api-keys`, `DELETE /api/api-keys/{id}` (admin).
- Cada clave pertenece a una empresa (`tenant_id`) y tiene un rol (`lectura` por defecto).
- Se envía en `X-API-Key: fmk_<prefijo>_<secreto>`.
- El texto completo se muestra **una sola vez**; en BD solo queda el hash.
- Una clave de lectura recibe 403 en escrituras; las de otra empresa no ven
  proyectos ajenos (404).
- Administración en **Usuarios y roles → Claves de API**.

## 10. Webhooks salientes

- CRUD: `GET|POST /api/webhooks`, `DELETE /api/webhooks/{id}` (admin).
- Eventos: `elemento.creado`, `elemento.actualizado`, `elemento.eliminado`,
  `orden.estado`.
- Cada entrega se firma con HMAC-SHA256 en `X-FiberMap-Signature` usando el
  secreto devuelto al crear el webhook.
- Protección SSRF: solo http/https, sin credenciales y sin IPs privadas,
  loopback o reservadas (se revalida antes de cada envío).
- Reintentos con `WEBHOOK_MAX_INTENTOS` (5 por defecto); al agotarse la entrega
  pasa a `muerto`.
- `GET /api/webhooks/entregas` y `POST /api/webhooks/procesar` para operación.

## 11. Pendiente

- Encolar el evento `orden.estado` al cambiar el estado de una orden.
- Backoff y alertas de entregas fallidas.
