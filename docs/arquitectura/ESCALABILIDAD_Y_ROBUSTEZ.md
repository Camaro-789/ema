# Escalabilidad, limpieza y robustez — qué falta

> **Fecha:** 2026-12-12
> **Alcance:** todo lo necesario para que el sistema aguante producción, varias
> empresas y datos reales. El aprovisionamiento real de OLT queda fuera (después).

## 1. Base de datos y rendimiento

1. **PostgreSQL + PostGIS** (bloqueado hoy: no hay Docker/psql en la máquina).
   - Migrar con Alembic, ensayar en copia y comparar conteos.
   - Índices espaciales GiST para geometrías; índices compuestos
     `(tenant_id, proyecto_id)`, `(proyecto_id, categoria)`, `(estado)`.
   - `EXPLAIN ANALYZE` de las consultas del mapa y de reportes.
2. **Connection pooling** (PgBouncer o pool nativo) y límites por worker.
3. **Eliminar N+1**: listados de elementos/puertos con `selectinload`/joins;
   hoy hay bucles que consultan por fila.
4. **Paginación real** en todos los listados (hoy operaciones la tiene; faltan
   elementos, auditoría, entregas de webhooks). Preferir cursor para tablas
   grandes.
5. **Particionado/retención** de `auditoria`, `webhook_eventos` y logs.
6. **Constraints reales**: FKs aplicadas (SQLite no las fuerza), `NOT NULL`,
   únicos por tenant, checks de rangos (división, puertos, longitudes).
7. **Backups automáticos + prueba de restauración** programada (los scripts ya
   existen; falta el cron y el simulacro).

## 2. Backend

1. **Jobs en segundo plano** (Arq/Celery/RQ) para reportes, importaciones,
   exportaciones grandes y webhooks. Hoy el envío es por CLI/cron.
2. **Idempotencia** en altas críticas (`Idempotency-Key`) y reintentos seguros.
3. **Outbox ya existe para webhooks**; añadir backoff exponencial, límite de
   intentos y dead-letter.
4. **Rate limiting** por API key/usuario y cuotas por empresa.
5. **Caché** (Redis) para catálogos, reglas y reportes repetidos.
6. **Errores homogéneos**: un handler global con `codigo`, `mensaje`, `detalle`
   y `request_id`; no devolver trazas.
7. **Validación estricta** con Pydantic y reglas de dominio en un solo lugar
   (ya hay base; faltan más checks y tests).
8. **Optimistic locking** ya existe en contenedores; extenderlo a edición de
   elementos y órdenes.
9. **Health/readiness** separados (`/api/health`, `/api/ready` con DB/cache).
10. **Protección SSRF** en webhooks: bloquear IPs privadas/loopback y esquemas
    distintos de http/https; allowlist opcional por empresa.

## 3. Seguridad

1. **Producción**: `AUTH_ENABLED=1`, secreto fuerte, sin admin por defecto,
   `CORS_ORIGINS` explícito, HTTPS obligatorio, `/docs` protegido o deshabilitado.
2. **Secretos** en variables/gestor (no en repo); rotación de `AUTH_SECRET` y de
   claves de API.
3. **Contraseñas**: política, bloqueo por intentos, 2FA para admin.
4. **API keys**: expiración, scopes por endpoint, rotación y último uso visible.
5. **Auditoría** de accesos y cambios, con retención y consulta.
6. **Dependencias**: `pip-audit`/`npm audit` en CI, Dependabot/Renovate.
7. **Cabeceras** de seguridad (CSP, HSTS, X-Content-Type-Options) y CSRF si se
   usan cookies.

## 4. Frontend y mapas

1. **Code splitting**: el bundle de islas ronda 721 KB; separar por isla y
   cargar bajo demanda (`React.lazy`).
2. **Virtualización** de tablas/listas grandes (clientes, puertos, auditoría).
3. **Carga por viewport** y **tiles vectoriales** para mapas grandes; clustering
   y simplificación de geometrías.
4. **Estado y errores**: error boundaries por isla, estados de carga/empty/error
   consistentes, reintentos con aviso.
5. **Offline**: resolución de conflictos al sincronizar (hoy hay cola; falta
   merge y detección de edición concurrente).
6. **Accesibilidad y teclado** en modales/menús.
7. **Telemetría** de errores del navegador (Sentry) y métricas de uso.

## 5. Limpieza (“borrar bots” y datos de prueba)

1. **Datos**: borrar usuarios/proyectos/elementos de demostración, tipos
   “TEST/E2E”, etiquetas temporales y BD sintéticas (`data/*_test.db`,
   `*_debug.db`, `tachira_pytest.db`) fuera de tests.
2. **Scripts**: los `backend/scripts/prueba_*`, `crear_base_prueba.py` y
   `limpiar_*` no deben ejecutarse en producción; moverlos a `tests/tools` o
   protegerlos con `--entorno=dev`.
3. **Automatizaciones**: revisar cron/workers; solo debe correr el procesador de
   webhooks y el programador de reportes. Nada de bots que creen datos.
4. **Adaptadores simulados**: el de OLT debe quedar detrás de flag y no
   responder como si fuera equipo real en producción.
5. **Código muerto**: retirar `host-legacy.js` por módulos, flags de funciones
   retiradas (rack, modales legacy) y CSS sin uso.
6. **localStorage**: limpiar claves de depuración (`popDyn*`, layouts viejos) al
   cambiar de versión.
7. **Logs**: no imprimir datos sensibles ni `print` de depuración en producción.

## 6. Pruebas y CI/CD

1. **CI obligatorio**: lint + typecheck + unit + integración + build + E2E smoke
   en cada PR.
2. **Cobertura** de reglas de dominio (puertos, splitters, cables, ODF, tenant).
3. **Pruebas de carga** (k6/Locust): mapa con miles de elementos, reportes,
   importación y webhooks.
4. **Pruebas de contrato** OpenAPI↔frontend (ya existe una guardia; ampliarla).
5. **Pruebas de aislamiento multiempresa** por tabla sensible.
6. **Migraciones**: siempre hacia adelante, con respaldo y prueba en copia;
   nunca editar una migración ya aplicada.
7. **Canary/rollback**: despliegue por versiones y rollback documentado.

## 7. Operación y observabilidad

1. **Contenedores** (API, worker, Postgres/PostGIS, Redis, proxy) y compose/K8s.
2. **Logs estructurados** con `request_id`, tenant y usuario; rotación.
3. **Métricas** (latencia, errores, colas, DB) y alertas (webhooks fallidos,
   backups, disco, 5xx).
4. **Tracing** (OpenTelemetry) para requests lentos.
5. **Runbooks**: caída de DB, restauración, rotación de secretos, webhooks
   caídos, importación fallida.

## 8. Orden recomendado

1. PostGIS + índices + paginación + N+1 (rendimiento real).
2. Seguridad de producción + limpieza de datos/scripts/bots.
3. CI completo + pruebas de carga + observabilidad.
4. Jobs en segundo plano + caché/rate limit.
5. Tiles vectoriales, virtualización y code splitting.
6. Aprovisionamiento OLT real (cuando haya equipo).

## 9. Estado actual (lo que ya está)

- Multiempresa en raíz, catálogos, tablas hijas y panel de empresas.
- Roles lectura/escritura aplicados en backend y reflejados en la UI.
- API keys por empresa, webhooks con outbox/firma y contrato documentado.
- Respaldos/restauración SQLite probados (PostgreSQL con `pg_dump/pg_restore`).
- Guardias de rutas, presets, tenant, permisos y motores.

Lo anterior es la base; lo de arriba es lo que convierte el sistema en producto
escalable y operable.

## Avance 2026-12-12

Implementado de este plan:

- `X-Request-ID` en todas las respuestas + logs de API con duración.
- Manejadores globales de error con `request_id` (400/401/403/404/422/500).
- `/api/ready` con chequeo de base de datos.
- 404 real para rutas `/api/...` desconocidas.
- Anti-SSRF en webhooks, límite de reintentos y estado `muerto`.
- Índices compuestos de rendimiento (migración `0020`) y cabeceras de seguridad.
- `/api/metrics` (JSON/Prometheus), rate limit opcional y paginación de elementos.
- Prefetch de puertos en CTO/cobertura (menos consultas N+1).
- Code splitting del bundle de islas (entry ~344 KB) y rutas del inspector de
  fibra corregidas (sin 404 silenciosos).
- Dashboard con distribución visual y Clientes paginado con total del servidor.
- Kit de despliegue: Docker Compose con PostGIS, Redis, API (Gunicorn), workers
  de webhooks/reportes y Caddy con TLS automático; evidencias en volumen.
- Guía completa en `docs/arquitectura/DESPLIEGUE.md`.
- Auditoría no destructiva de datos de prueba (`auditar_datos_prueba.py`).
- `.env.example` con las variables de producción.
- CI existente con build de islas + suite backend + contratos OpenAPI.

Siguiente: PostGIS/índices/paginación, rate limiting, métricas y limpieza de
datos/scripts de prueba.
