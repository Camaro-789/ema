# PostGIS y teselas vectoriales: cómo hacerlo

> **Fecha:** 2026-12-12
> **Estado:** kit preparado (`deploy/docker-compose.dev.yml`, migración `0021`,
> `deploy/martin.yaml`, script de migración). Falta instalar Docker/PostgreSQL
> en tu máquina y ejecutarlo.

## 1. Qué hace falta

1. **PostgreSQL 16 + PostGIS** (base de datos con geometrías e índices espaciales).
2. **Servidor de teselas**: Martin (recomendado) o `pg_tileserv`.
3. **Frontend** conectado a las teselas (paso final, cuando el servidor exista).

Sin PostGIS puedes seguir trabajando con SQLite; esto es para escala.

## 2. Opción recomendada: Docker Desktop en Windows

1. Instala **Docker Desktop** con WSL2 y reinicia.
2. En el repo:

```powershell
docker compose -f deploy/docker-compose.dev.yml up -d db redis martin
docker compose -f deploy/docker-compose.dev.yml ps
```

Queda:
- PostgreSQL/PostGIS en `localhost:5433` (usuario `fibermap`, clave `fibermap_dev`).
- Redis en `localhost:6380`.
- Martin en `http://localhost:3000`.

3. Instala el driver en tu Python local (si no lo tienes):

```powershell
pip install psycopg2-binary
```

4. Migra el esquema (crea tablas, índices y, si hay PostGIS, `geom` + GiST):

```powershell
cd backend
$env:DATABASE_URL='postgresql+psycopg2://fibermap:fibermap_dev@127.0.0.1:5433/fibermap'
python scripts/init_prod.py
```

5. Copia tus datos (primero simula, luego copia):

```powershell
python scripts/migrar_sqlite_a_postgres.py `
  --origen tachira_maps.db `
  --destino postgresql+psycopg2://fibermap:fibermap_dev@127.0.0.1:5433/fibermap `
  --dry-run

python scripts/migrar_sqlite_a_postgres.py `
  --origen tachira_maps.db `
  --destino postgresql+psycopg2://fibermap:fibermap_dev@127.0.0.1:5433/fibermap
```

El script **solo lee** el SQLite y preserva ids/relaciones; ajusta las secuencias.

6. Verifica:

```sql
SELECT postgis_version();
SELECT count(*) FROM ftth_elementos;
SELECT count(*) FROM ftth_elementos WHERE geom IS NOT NULL;
```

7. Arranca la app apuntando a PostgreSQL:

```powershell
$env:DATABASE_URL='postgresql+psycopg2://fibermap:fibermap_dev@127.0.0.1:5433/fibermap'
$env:REDIS_URL='redis://127.0.0.1:6380/0'
$env:TILES_URL='http://127.0.0.1:3000'
python -m uvicorn app.main:app --port 8000
```

## 3. Teselas con Martin

- Catálogo: `http://localhost:3000/catalog`
- Tesela: `http://localhost:3000/ftth_elementos/{z}/{x}/{y}`
- Config: `deploy/martin.yaml` (tabla `ftth_elementos`, columna `geom`, SRID 4326).

La migración `0021`:
- crea `geom geometry(Geometry,4326)`;
- la rellena desde `lat/lon` (puntos) o `coords_json` (líneas);
- mantiene `geom` al día con un trigger;
- crea índice **GiST**.

## 4. Conectar el mapa a las teselas (implementado en Fase 4B)

Cuando Martin responda (`TILES_URL` definido y `TILES_ENABLED=1`, que es el
valor por defecto si hay URL), `/api/config/flags` devuelve
`tiles_url`/`tiles_enabled=true` y el m?dulo `frontend/js/mapa/ftth-tiles.js`
agrega autom?ticamente la fuente vectorial:

```js
map.addSource('ftth-tiles', {
  type: 'vector',
  tiles: [`${TILES_URL}/ftth_elementos/{z}/{x}/{y}`],
  minzoom: 0,
  maxzoom: 18,
});
```

y las capas `ftth-tiles-ductos-layer`, `ftth-tiles-cables-layer` y
`ftth-tiles-points-layer`. En ese modo se ocultan las capas visuales GeoJSON
equivalentes; clics, men? contextual, tooltip, trazado y filtros de carpetas
siguen funcionando (las features de tesela se hidratan por `id` con
`_currentFeatures`). La edici?n contin?a por los endpoints GeoJSON actuales.

Si adem?s quieres clustering nativo de puntos en modo GeoJSON (sin teselas),
activa `CLUSTERING_ENABLED=1` (por defecto est? apagado): el m?dulo
`ftth-clusters.js` agrupa puntos hasta zoom 14 y deja las capas individuales a
partir de ese zoom.

## 5. Alternativas

- **PostgreSQL nativo** (sin Docker): instalador de EDB + Stack Builder → PostGIS.
  Luego Martin como binario (`martin` descargable) apuntando a la BD.
- **PMTiles/tippecanoe** (teselas estáticas): exportas GeoJSON y generas un
  `.pmtiles`; bueno para capas de solo lectura, pero hay que regenerar al cambiar
  datos. Para datos vivos, Martin es mejor.

## 6. Lo que falta después de esto

1. Validar rendimiento con tus datos reales (`EXPLAIN ANALYZE`, conteos).
2. Añadir la fuente vectorial al mapa y comparar visualmente con el GeoJSON.
3. Ajustar `minzoom/maxzoom`, simplificación y estilos.
4. Mover reportes/consultas pesadas a PostgreSQL si hace falta.

## 6.1 Avance Fase 4A (2026-12-19)

- `GET /api/elementos/todos` acepta `categoria` y `bbox`
  (`min_lon,min_lat,max_lon,max_lat`) además de `limite`/`offset`.
- En PostgreSQL con PostGIS el bbox se resuelve con `ST_Intersects` sobre
  `geom` (índice GiST de `0021`); en SQLite se filtra en memoria con el mismo
  criterio punto/línea.
- Las respuestas incluyen `total`, `hay_mas` y cabeceras `X-Total-Count`,
  `X-Limit` y `X-Offset`; los listados de auditoría, webhooks/entregas,
  eventos OTDR y órdenes también exponen `X-Total-Count`.
- Benchmark ligero: `python backend/scripts/benchmark_mapa.py --url ...`.
- La fuente vectorial Martin y el clustering quedan para la Fase 4B cuando
  exista el servidor de teselas.

## 7. Qué NO cambia

- La app sigue funcionando con SQLite si no defines `DATABASE_URL` de Postgres.
- La migración `0021` no hace nada en SQLite ni en PostgreSQL sin PostGIS.
- Los datos de `tachira_maps.db` no se modifican al copiar.
