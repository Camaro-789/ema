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
cd ui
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
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
cd ui
npm.cmd run build
```

Las pruebas usan una copia sintética de la base de datos. **Nunca** se debe
modificar `backend/tachira_maps.db` desde scripts de prueba.

## Estructura

- `backend/app/api/`: endpoints FastAPI.
- `backend/app/domain/`: reglas ópticas y trazabilidad.
- `backend/app/models/`: modelos SQLAlchemy.
- `frontend/`: shell HTML, CSS y motores legacy empaquetados por `ui/vite-legacy-plugin.ts`.
- `ui/src/app/`: `AppShell` único y API pública `app`.
- `ui/src/islands/` y `ui/src/components/ui/`: islas y componentes React + shadcn/ui.
- `ui/src/lib/`: servicios TS internos (estado, auth, proyecto, mapa, eventos, capas, catálogo y adaptadores legacy).
- `docs/arquitectura/`: documentación vigente de arquitectura, motores, API y despliegue.

## Estado

El frontend está montado sobre un único `AppShell` React con servicios TS internos y
motores legacy empaquetados tras un facade interno. El `window` real no expone globals
de aplicación (`FTTH*`, `ShadcnIslands`, `map`, `currentProjectId`). Las reglas de
extensión y limpieza están en `AGENTS.md` y `.agents/skills/`.
