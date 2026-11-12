# Registro de Reorganización Estructural de Map OLT

**Fecha:** 11 de Noviembre de 2026  
**Rama de Trabajo:** `reorganizacion-estructura`  
**Objetivo:** Reorganización limpia de carpetas por dominios, higiene de artefactos y desacoplamiento de código legado sin alterar el comportamiento en ejecución.

---

## 1. Tabla de Transformación de Rutas (`ruta_anterior` ➔ `ruta_nueva`)

Obtenida a partir del historial de `git log --name-status pre-etapa-0..HEAD`:

| Ruta Anterior | Ruta Nueva | Tipo de Movimiento |
| :--- | :--- | :--- |
| `backend/tachira_maps_respaldo_*.db` | `D:\Backups\MapOLT\` | Respaldo externo fuera del repo |
| `1.4/` (submódulo/git residual) | `D:\Backups\MapOLT\archivado_20261111\1.4\` | Archivado fuera del repo |
| `backend/_dto_test.db`, `ftth.db`, `...` | `data/` (ignorado por Git) | Aislamiento de bases temporales |
| `backend/app/routers/ai.py` | `backend/app/legado/ai.py` | `git mv` (Archivado de router legado) |
| `backend/app/routers/formats.py` | `backend/app/legado/formats.py` | `git mv` (Archivado de router legado) |
| `backend/app/routers/layers.py` | `backend/app/legado/layers.py` | `git mv` (Archivado de router legado) |
| `backend/app/routers/maps.py` | `backend/app/legado/maps.py` | `git mv` (Archivado de router legado) |
| `backend/app/routers/types.py` | `backend/app/legado/types.py` | `git mv` (Archivado de router legado) |
| `docs/ARCHITECTURE_BACKEND.md` | `docs/arquitectura/ARCHITECTURE_BACKEND.md` | `git mv` |
| `docs/DISENO_CAPA_LOGICA.md` | `docs/arquitectura/DISENO_CAPA_LOGICA.md` | `git mv` |
| `docs/ENTORNO.md` | `docs/arquitectura/ENTORNO.md` | `git mv` |
| `frontend/js/plantillas-visuales/Fibra_propiedades.htm` | `frontend/referencia/Fibra_propiedades.htm` | `git mv` (Solo lectura) |
| `backend/tests/herramientas/generar_vectores.py` | `backend/tests/e2e/herramientas/generar_vectores.py` | `git mv` |
| `backend/tests/herramientas/prueba_pop_playwright.py` | `backend/tests/e2e/herramientas/prueba_pop_playwright.py`| `git mv` |
| `backend/tests/test_cables.py` | `backend/tests/integracion/test_cables.py` | `git mv` |
| `backend/tests/test_integridad.py` | `backend/tests/integracion/test_integridad.py` | `git mv` |
| `backend/tests/test_olt_hibrido.py` | `backend/tests/integracion/test_olt_hibrido.py` | `git mv` |
| `backend/tests/test_trazabilidad_multisalto.py` | `backend/tests/integracion/test_trazabilidad_multisalto.py` | `git mv` |
| `backend/tests/test_frontend_sintaxis.py` | `backend/tests/unit/test_frontend_sintaxis.py` | `git mv` |
| `backend/tests/test_reglas_vectores.py` | `backend/tests/vectores/test_reglas_vectores.py` | `git mv` |
| `backend/tests/vectores_reglas.json` | `backend/tests/vectores/vectores_reglas.json` | `git mv` |
| `backend/app/routers/` | `backend/app/api/` | `git mv` de directorio completo |
| `frontend/js/ftth-mapa.js` | `frontend/js/mapa/ftth-mapa.js` | `git mv` |
| `frontend/js/ftth-tipos.js` | `frontend/js/catalogo/ftth-tipos.js` | `git mv` |
| `frontend/js/plantillas-visuales/` | `frontend/js/catalogo/plantillas-visuales/` | `git mv` |
| `frontend/js/ftth-diagrama.js` | `frontend/js/diagrama/ftth-diagrama.js` | `git mv` |
| `frontend/js/ftth-fusiones.js` | `frontend/js/diagrama/ftth-fusiones.js` | `git mv` |
| `frontend/js/ftth-hilos.js` | `frontend/js/diagrama/ftth-hilos.js` | `git mv` |
| `frontend/js/ftth-fibra-inspector.js` | `frontend/js/diagrama/ftth-fibra-inspector.js` | `git mv` |
| `frontend/js/ftth-luz-global.js` | `frontend/js/trazabilidad/ftth-luz-global.js` | `git mv` |

---

## 2. Resultados de Pruebas (Antes vs Después)

| Prueba / Comprobación | Línea Base (Etapa 0) | Estado Final (Etapa 6) | Resultado |
| :--- | :--- | :--- | :--- |
| **Pytest Backend (sin E2E)** | 585 pruebas pasadas (7.05 s) | **588 pruebas pasadas** (6.05 s) | ✅ Verde (+3 pruebas: sintaxis recursiva + guardia de `referencia/`) |
| **Prueba E2E Playwright** | No completaba por esperar POP nativo en armario | **100% exitosa** (`test_etapa5_ui.py`) | ✅ Verde (carga mapa, abre caja NAP, manga y armario por iframe) |
| **Rutas OpenAPI Válidas** | 59 paths | **48 paths** | ✅ Verde (solo desaparecieron las 11 de routers legados) |
| **Enlaces de Frontend** | Rutas planas en `js/` | Verificación de 100% de `src`, `href` e `import` existentes | ✅ Verde (`verify_frontend_links.py`) |

---

## 3. Rutas de la API Retiradas (Etapa 2 - Routers Legados)

Se retiraron exactamente **11 rutas** asociadas a los 5 routers cartográficos de Mapbox/Carto archivados en `backend/app/legado/`:
1. `/api/v1/ai/analyze`
2. `/api/v1/ai/health`
3. `/api/v1/formats/export/{format}`
4. `/api/v1/formats/formats`
5. `/api/v1/formats/import`
6. `/api/v1/layers/layers`
7. `/api/v1/layers/layers/{layer_id}`
8. `/api/v1/maps/projects`
9. `/api/v1/maps/projects/{project_id}`
10. `/api/v1/object-types`
11. `/api/v1/object-types/{type_id}`

Ningún endpoint activo de FTTH (`/api/elementos`, `/api/nodos`, `/api/tipos`, `/api/cables`, etc.) fue alterado.

---

## 4. Integridad Criptográfica (SHA-256 Antes vs Después)

| Artefacto | SHA-256 Inicial (Línea Base) | SHA-256 Final (Etapa 6) | Coincidencia |
| :--- | :--- | :--- | :--- |
| `frontend/pop_gestor_v25.html` | `33cba4318d4c5faf2c02cdf9fa55ef6d42a94e36b6094469a9e3c71352c91acc` | `33cba4318d4c5faf2c02cdf9fa55ef6d42a94e36b6094469a9e3c71352c91acc` | **100% Exacto** |
| `backend/tachira_maps.db` (real)| `fd3161785b9dc15dad900a37d09073b0d50c71c1aca187446bd5417a7a540f03` | `fd3161785b9dc15dad900a37d09073b0d50c71c1aca187446bd5417a7a540f03` | **100% Exacto** |

---

## 5. Investigación: ¿Por qué existen las tablas `map_*` si se creía que la migración 0002 las eliminaba?

- **Hallazgo:** Se inspeccionó la cadena de revisiones Alembic en `backend/migrations/versions/`.
  - La migración `0002_revision.py` (Revision ID: `0002_revision`) **no** elimina tablas de mapa; su función es únicamente añadir la columna `revision` en `ftth_elementos` para el soporte de control de concurrencia optimista (`esquema.paso_revision`).
  - No existe ninguna migración en el historial que ejecute sentencias `DROP TABLE` sobre `map_layers`, `map_object_types`, `map_projects` o `vector_tiles`.
  - Las tablas fueron creadas originalmente por `Base.metadata.create_all(bind=engine)` a partir de los modelos de `backend/app/models/spatial.py`.
  - Permanecen en `tachira_maps.db` porque nunca se emitió una migración DDL que las purgase formalmente.
- **Aclaración sobre `alembic_version`:** La tabla `alembic_version` **no es una tabla huérfana ni un residuo**. Es la tabla interna del framework Alembic que almacena el identificador del esquema vigente (`0004_conexion_meta`). Si se eliminase, el sistema de migraciones perdería el puntero de estado de la base de datos.

---

## 6. Lista de Tareas Pendientes para Siguientes Fases

1. **Modularizar `backend/app/api/ftth_logica.py`:** Monolito de 152.6 KB y 3,806 líneas. Extraer la lógica de sangrado de cables, balance de empalmes y matemáticas de trazabilidad hacia servicios puros en `backend/app/domain/servicios.py`.
2. **Separar `frontend/js/ftth-pop-papel.js`:** Desacoplar la responsabilidad del archivo dividiéndolo en:
   - Anfitrión del iframe para el gestor de armario legado.
   - Motor Canvas/DOM nativo para Cajas NAP y Mangas.
3. **Retirar el puente `pop-v25-mapolt-bridge.js`:** Una vez que la suite `frontend/js/pop/` alcance paridad con el gestor de armarios y se active `POP_NATIVO_EN_ARMARIO=True`, archivar `pop_gestor_v25.html` y retirar el puente y el endpoint `/api/elementos/{id}/conexiones-sincronizar`.
4. **Purga formal de tablas legadas de mapa:** Elaborar una migración Alembic `0005_purgar_tablas_carto.py` que realice el `DROP TABLE` controlado de `map_layers`, `map_object_types`, `map_projects` y `vector_tiles`, retirando también `backend/app/models/spatial.py`.
5. **Limpieza de llamadas en frontend legado:** Actualizar `frontend/js/app.js` y `frontend/js/ftth-proyectos.js` para retirar los intentos de fetch hacia `/api/v1/formats` y `/api/v1/maps/projects`.
