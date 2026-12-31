# Despliegue en producción (VPS + dominio)

> **Fecha:** 2026-12-12
> **Objetivo:** publicar FiberMap/MapOLT con HTTPS, PostGIS, Redis, workers y
> respaldos, usando Docker Compose y Caddy.

## 1. Requisitos

- VPS Linux (Ubuntu 22.04/24.04 recomendado), 2–4 vCPU y 4–8 GB RAM.
- Docker Engine + Compose plugin.
- Dominio con registro DNS:
  - `A  app.midominio.com  →  IP_DEL_VPS`
  - (opcional IPv6 `AAAA`).
- Puertos 80 y 443 abiertos.

## 2. Primer despliegue

```bash
git clone <repo> fibermap && cd fibermap
cp deploy/.env.prod.example .env.prod
# edita dominio, contraseñas, AUTH_SECRET, ADMIN_PASSWORD, CORS_ORIGINS

docker compose --env-file .env.prod -f deploy/docker-compose.prod.yml up -d --build
docker compose --env-file .env.prod -f deploy/docker-compose.prod.yml ps
```

Qué levanta:

| Servicio | Función |
|---|---|
| `db` | PostgreSQL 16 + PostGIS 3.4 (volumen `pgdata`). |
| `redis` | Rate limiting/caché futura (volumen `redisdata`). |
| `api` | Gunicorn + Uvicorn workers; corre migraciones una vez al arrancar. |
| `worker-webhooks` | Procesa la cola de webhooks cada 60 s con reintentos. |
| `worker-reportes` | Único proceso que ejecuta reportes programados. |
| `caddy` | HTTPS automático (Let's Encrypt) y proxy a `api:8000`. |

La API **no** publica el puerto 8000: solo se accede por Caddy.

## 3. Variables importantes (`.env.prod`)

- `DOMAIN`, `POSTGRES_*`, `AUTH_SECRET`, `ADMIN_PASSWORD`, `CORS_ORIGINS`.
- `WEB_CONCURRENCY` (4 por defecto), `RATE_LIMIT_RPM` (600 por defecto).
- `REPORTES_INTERVALO`, `WEBHOOK_MAX_INTENTOS`.
- `EVIDENCIAS_DIR=/data/evidencias` lo fija el compose (volumen persistente).

No subas `.env.prod` al repositorio.

## 4. Actualizaciones

```bash
git pull
docker compose --env-file .env.prod -f deploy/docker-compose.prod.yml up -d --build
docker compose --env-file .env.prod -f deploy/docker-compose.prod.yml ps
```

- El entrypoint de la API ejecuta `scripts/init_prod.py` (Alembic) antes de los
  workers; los workers esperan a que la API esté `healthy`.
- Si una migración falla, la API no arranca y Caddy devuelve error: revisa
  `docker compose logs api`.

## 5. Respaldos y restauración

PostgreSQL:

```bash
docker compose exec -T db pg_dump -U fibermap -Fc fibermap > backup_$(date +%F).dump
docker compose exec -T db pg_restore -U fibermap -d fibermap --clean --if-exists < backup.dump
```

Evidencias (fotos):

```bash
docker run --rm -v fibermap_evidencias:/data -v $PWD:/backup alpine \
  tar czf /backup/evidencias_$(date +%F).tgz -C /data .
```

Programa ambos en cron y **prueba la restauración** en una base temporal.

## 6. Operación y salud

- `https://TU_DOMINIO/api/health` → proceso vivo.
- `https://TU_DOMINIO/api/ready` → base de datos disponible.
- `https://TU_DOMINIO/api/metrics` (JSON) o `?formato=prometheus`.
- Logs: `docker compose logs -f api worker-webhooks worker-reportes caddy`.
- Errores: busca `request_id` en logs y en la respuesta del cliente.

## 7. Escalado

- Aumenta `WEB_CONCURRENCY` según CPU.
- Redis ya está disponible para rate limit; para caché multiworker se puede
  añadir una capa de caché sobre catálogos.
- Los workers son independientes: escala `worker-webhooks` a una sola instancia
  (para no duplicar entregas) y `worker-reportes` a una sola.
- PostGIS e índices de la migración `0020` son la base para mapas grandes;
  siguiente paso: tiles vectoriales y paginación por viewport.

## 8. Seguridad mínima antes de publicar

- `AUTH_ENABLED=1`, `AUTH_SECRET` largo y único, `ADMIN_PASSWORD` fuerte.
- `CORS_ORIGINS=https://TU_DOMINIO` (nunca `*`).
- `/docs` y `/openapi.json`: decidir si se exponen; si no, bloquear en Caddy.
- Firewall: solo 22, 80 y 443.
- Backups cifrados y fuera del VPS.
- Rotar `AUTH_SECRET` si se filtra (invalida sesiones).

## 9. Sin Docker (alternativa)

- Python 3.12 + PostgreSQL/PostGIS + Redis.
- `pip install -r backend/requirements.txt`.
- `python backend/scripts/init_prod.py` y luego
  `gunicorn app.main:app -k uvicorn.workers.UvicornWorker -w 4 -b 127.0.0.1:8000`
  desde `backend/`.
- Nginx/Caddy delante con TLS.

## 10. Checklist de salida a producción

- [ ] Dominio apunta al VPS y HTTPS válido.
- [ ] Login admin funciona y las claves por defecto fueron cambiadas.
- [ ] `/api/ready` en 200 y `/api/metrics` responde.
- [ ] Backup y restauración probados.
- [ ] Webhooks y reportes programados corren en sus workers.
- [ ] Evidencias persisten tras reiniciar contenedores.
- [ ] Rate limit activo y CORS restringido.
- [ ] Logs y alertas revisados.
