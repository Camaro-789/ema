# MapOLT / FiberMap

Sistema de mapeo y gestión de redes FTTH: mapa (MapLibre GL), diagramas de
armario/caja/manga, trazabilidad óptica, presupuesto de potencia y catálogo de
tipos.

## Requisitos

- Python 3.12+ (el entorno de desarrollo usa 3.14).
- Node.js 22+ (el entorno de desarrollo usa 24).
- Docker opcional para PostgreSQL/PostGIS.

## Arranque local

```powershell
# Backend
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend islas (en otra terminal)
cd frontend
npm ci
npm run build
```

La aplicación completa se sirve en `http://127.0.0.1:8000/`.
El backend sirve `frontend/` y monta las islas compiladas en `/ui-islands`.

## Configuración

Copia `.env.example` y exporta las variables en tu entorno. El backend **no**
carga `.env` automáticamente.

Variables principales:

- `DATABASE_URL`: SQLite por defecto; PostgreSQL/PostGIS en producción.
- `CORS_ORIGINS`: `*` en desarrollo; dominios concretos en producción.
- `AUTH_ENABLED`: `1` exige login; `0` deja el modo desarrollo sin login.
- `AUTH_SECRET`: secreto HMAC de los tokens. **Obligatorio en producción.**
- `AUTH_TOKEN_TTL_MIN`: vigencia del token en minutos (720 por defecto).
- `ADMIN_USERNAME` / `ADMIN_PASSWORD`: admin inicial si no hay usuarios.
- `POP_V25_ENABLED`: acceso al diagrama POP heredado.
- `POP_NATIVO_EN_ARMARIO`: usa el motor nativo de armario.

### Primer acceso

Con `AUTH_ENABLED=1` y sin usuarios, el arranque crea `admin`. Si no definiste
`ADMIN_PASSWORD`, imprime una contraseña temporal en consola. Si la perdiste:

```powershell
cd backend
python scripts/reset_admin_password.py --username admin
```

## Pruebas

```powershell
python backend/scripts/gate.py
```

O por separado:

```powershell
cd frontend
npm.cmd run build
npm.cmd run lint
npm.cmd run test
cd ..
python -m pytest backend/tests -q
```

Las pruebas usan una copia sintética de la base de datos. **Nunca** se debe
modificar `backend/tachira_maps.db` desde scripts de prueba.

## Estructura

- `backend/app/api/`: endpoints FastAPI.
- `backend/app/domain/`: reglas ópticas y trazabilidad.
- `backend/app/models/`: modelos SQLAlchemy.
- `frontend/`: cliente web unificado (`index.html`, configuración Vite/TS y paquete npm).
- `frontend/public/`: hojas de estilo (`css/`), iconos (`assets/`), `map-style.json`, `manifest.webmanifest` y `sw.js`.
- `frontend/src/app/`: `AppShell` único y API pública `app`.
- `frontend/src/islands/` y `frontend/src/components/ui/`: islas y componentes React 19 + shadcn/ui.
- `frontend/src/lib/`: motores y servicios 100% TypeScript (mapa, diagrama, caja/manga, trazabilidad, armario POP v25 bajo `pop/engine/**`, estado, auth, proyecto, eventos, capas y catálogo).
- `deploy/`: configuraciones de despliegue (`Caddyfile`, `martin.yaml`, `docker-compose.{dev,postgis,prod}.yml`, `.env.prod.example`).
- `scripts/`: utilidades de arranque y verificación local (`Iniciar_FiberMap.bat`, `verificar_todo.ps1`).
- `docs/arquitectura/`: documentación vigente de arquitectura, motores, API y despliegue.

## Estado

El frontend está 100% en TypeScript (`frontend/js/` = 0 archivos), montado sobre un
único `AppShell` React con servicios y motores TS internos tras un facade interno.
El `window` real no expone globals de aplicación (`FTTH*`, `ShadcnIslands`, `map`,
`currentProjectId`). Las reglas de extensión y limpieza están en `AGENTS.md` y
`.agents/skills/`.
