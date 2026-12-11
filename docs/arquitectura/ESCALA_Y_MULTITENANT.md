# Escala, PostGIS y multiempresa (Fase E)

> **Fecha:** 2026-12-10
> **Estado:** vertical parcial implementado; PostGIS requiere infraestructura externa.

---

## 1. Lo implementado

### Paginación
- `GET /api/operaciones/ordenes` acepta `limite` (1–1000) y `offset`.
- Evita cargar todas las órdenes en proyectos grandes.

### Tenant en módulos nuevos
- `tenant_id` en `ftth_cuadrillas`, `ftth_ordenes_trabajo`, `ftth_olt_onus` y `ftth_olt_alarmas`.
- Las consultas de operaciones y OLT filtran por el tenant del usuario.
- El usuario de desarrollo y los datos existentes usan `tenant_id = 1`.

### OLT aislada por tenant
- Inventario ONU, alarmas y aprovisionamiento ya respetan `tenant_id`.

---

## 2. Multiempresa: qué falta

La separación completa exige filtrar **todas** las tablas de negocio por
`tenant_id`, no solo las nuevas:

- `ftth_elementos`, `ftth_tipos`, `ftth_carpetas`, cables/fibras/puertos.
- `map_projects`.
- `ftth_clientes`, contratos, ONTs y asignaciones.
- Reportes y programados.

Plan recomendado:

1. Añadir `tenant_id` a las tablas que faltan (migraciones aditivas).
2. Crear una dependencia `tenant_actual` y aplicarla en cada consulta.
3. Añadir índices compuestos `(tenant_id, proyecto_id)`.
4. Tests de aislamiento: un tenant no ve ni modifica datos de otro.
5. Panel de administración de empresas.

---

## 3. PostGIS: qué falta y cómo se haría

Hoy la base es **SQLite** y no hay índice espacial. Para volúmenes grandes:

1. Provisionar PostgreSQL 15+ con la extensión **PostGIS**.
2. Cambiar `DATABASE_URL` a `postgresql+psycopg2://...`.
3. Migrar las coordenadas a columnas `geometry(Point, 4326)` y
   `geometry(LineString, 4326)`.
4. Crear índices `GIST`.
5. Reemplazar los cálculos Haversine por funciones PostGIS (`ST_Distance`,
   `ST_DWithin`).
6. Servir tiles vectoriales (`ST_AsMVT`) o usar un servidor de tiles.
7. Añadir paginación y límites en todos los listados.

**No se implementó** porque requiere una instancia PostgreSQL/PostGIS real y
una migración de datos que no debe hacerse a ciegas sobre la BD de desarrollo.

---

## 4. Criterio para declarar Fase E terminada

- [ ] PostgreSQL + PostGIS en producción.
- [ ] Todas las tablas de negocio con `tenant_id` y filtros verificados.
- [ ] Tests de aislamiento entre dos tenants.
- [ ] Un proyecto con miles de elementos carga con tiles y paginación.
- [ ] Backups y restauración probados.
