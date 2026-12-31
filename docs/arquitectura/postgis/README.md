# Migración a PostgreSQL + PostGIS

> **Estado:** infraestructura preparada; la app sigue en SQLite hasta ejecutar la
> migración de datos y las columnas espaciales.

## 1. Levantar PostGIS

```powershell
docker compose -f deploy/docker-compose.postgis.yml up -d
```

Queda en `localhost:5433` con base `mapolt`, usuario `mapolt`, clave `mapolt`
(solo desarrollo).

## 2. Apuntar el backend

```powershell
$env:DATABASE_URL="postgresql+psycopg2://mapolt:mapolt@localhost:5433/mapolt"
cd backend
python -m alembic upgrade head
python -m uvicorn app.main:app --port 8000
```

## 3. Migrar coordenadas a geometry

Las tablas actuales guardan `lat`/`lon` y `coords_json`. La migración debe:

1. Añadir `geom geometry(Point, 4326)` a elementos puntuales.
2. Añadir `geom geometry(LineString, 4326)` a cables/ductos.
3. Poblar con `ST_SetSRID(ST_MakePoint(lon, lat), 4326)`.
4. Crear índices `GIST`.
5. Cambiar los cálculos Haversine por `ST_Distance`/`ST_DWithin`.

**No se ejecutó** en este entorno porque no hay una instancia PostGIS levantada y
la migración de la BD real debe hacerse con respaldo y ventana de mantenimiento.

## 4. Tiles vectoriales y paginación

- `ST_AsMVT` para capas vectoriales por zoom.
- Paginación ya implementada en órdenes (`limite`/`offset`); extenderla a
  clientes, elementos y reportes.
- Caché de tiles con ETag.

## 5. Criterio de aceptación

- [ ] PostGIS con la red migrada y verificada.
- [ ] Índices GIST y consultas por caja/zoom.
- [ ] Tiles vectoriales servidos al mapa.
- [ ] Tests de rendimiento con miles de elementos.
