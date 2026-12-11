# Escala, PostGIS y multiempresa (Fase E)

> **Fecha:** 2026-12-11
> **Estado:** tenant en la raíz implementado; PostGIS requiere infraestructura externa.

---

## 1. Lo implementado

### Paginación
- `GET /api/operaciones/ordenes` acepta `limite` (1–1000) y `offset`.
- Evita cargar todas las órdenes en proyectos grandes.

### Tenant en la raíz de la red
- `tenant_id` en `map_projects` y `ftth_elementos` (migración `0014`).
- El **proyecto** es la raíz: si un usuario no puede ver un proyecto, no puede
  ver sus elementos, tipos, carpetas, cables, puertos ni reportes.
- Endpoints protegidos: proyectos, elementos, tipos, carpetas, exportación,
  importación a red, clientes, reportes y operaciones.
- Helpers en `backend/app/tenant.py`:
  - `proyecto_del_tenant`, `elemento_del_tenant`, `tipo_del_tenant`.

### Tenant en módulos con dueño propio
- `ftth_cuadrillas`, `ftth_ordenes_trabajo`, `ftth_olt_onus`, `ftth_olt_alarmas`,
  `ftth_reportes_programados`, `ftth_clientes`, contratos, ONTs y puertos.
- El usuario de desarrollo y los datos existentes usan `tenant_id = 1`.

### Pruebas
- `backend/tests/unit/test_tenant.py`: un tenant 1 no ve el proyecto ni el
  elemento de un tenant 2 (helper + API + 404).

---

## 2. Multiempresa: qué falta

La raíz ya está aislada. Falta cerrar los bordes:

- Filtrar por `tenant_id` en endpoints auxiliares que hoy confían en el
  `elemento_id`/`proyecto_id` sin comprobar el proyecto.
- Añadir `tenant_id` directo a tablas hijas si se quiere defensa en profundidad:
  `ftth_tipos`, `ftth_cable_fibras`, `ftth_fibra_extremos`, `ftth_puertos`,
  `ftth_etiquetas`, `ftth_colores`, `ftth_carpetas`, `ftth_secuencias`.
- Índices compuestos `(tenant_id, proyecto_id)`.
- Panel de administración de empresas y asignación de usuarios a tenant.
- Tests de aislamiento para cada módulo (hoy hay prueba de la raíz).

**Conclusión:** el aislamiento funcional por proyecto ya existe. La “defensa en
profundidad” tabla por tabla es el siguiente paso, no un bloqueo.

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
