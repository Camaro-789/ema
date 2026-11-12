# Informe de Estructura y Dependencias del Proyecto Map OLT

**Fecha:** 11 de Noviembre de 2026 | **Modo de Análisis:** Solo Lectura | **Alcance:** Repositorio Map OLT (`d:\Desktop\VS\ema`)

---

## A. Inventario General

- **Archivos y Volumen:** 883 archivos, 157 carpetas, totalizando **16.63 MB** (excluyendo directorio interno `.git/`).
- **Carpetas vacías o residuales:** `backend/app/schemas/` y `backend/app/static/` (sin archivos), `frontend/img/` (solo `.gitkeep`).
- **Archivos mayores de 100 KB:**

| Archivo | Tamaño | Tipo / Estado |
| :--- | :--- | :--- |
| `backend/tachira_maps.db` | 5.22 MB | Base SQLite local (Ignorada por Git) |
| `backend/tachira_maps_respaldo_20260923_232539.db` | 5.20 MB | Respaldo SQLite histórico (Ignorado por Git) |
| `backend/tachira_maps_respaldo_20260923_232613.db` | 5.20 MB | Respaldo SQLite histórico duplicado (Ignorado por Git) |
| `frontend/pop_gestor_v25.html` | 213.8 KB | Gestor legado de Armario en HTML monolítico |
| `backend/app/routers/ftth_logica.py` | 152.6 KB | Router principal FTTH (3,806 líneas) |
| `frontend/js/ftth-pop-papel.js` | 146.6 KB | Motor visual de Contenedores y Puente v25 |
| `frontend/js/ftth-mapa.js` | 128.6 KB | Controlador de mapa geográfico MapLibre GL |

- **Presencia de artefactos y estado en `.gitignore`:**
  - Archivos `.db` y respaldos: **Presentes** en `backend/` | **Ignorados por git** (`*.db`).
  - Archivos `.zip` y `.log`: **No presentes** en el repositorio activo | **Ignorados** (`*.log`).
  - Temporales y cachés: **Presentes** (`.pytest_cache/`, `backend/_dto_test.db`) | **Ignorados**.
  - `__pycache__`: **Presente** en módulos de Python | **Ignorado** (`__pycache__/`).
  - Entornos virtuales: `.venv/` **Presente** en raíz (10.6 MB) | **Ignorado** (`.venv/`).
  - `node_modules`: **No presente** | **Ignorado** (`node_modules/`).
  - Carpeta `1.4/`: **Presente** con subdirectorio `.git` muerto de versión anterior (1.6 MB) | **Ignorada** (`1.4/`).
- **Duplicados exactos (SHA-256):** 26 grupos identificados. Destacan copias idénticas de respaldos `.db` (`232539.db` vs `232613.db`) y archivos de configuración redundantes. Ver detalle en `duplicados.csv`.
- **Entorno externo (`d:\Desktop\VS`):** Contiene `000/`, `1.5/`, `POR BORRAR/`, `v1.3/`. No se detectaron scripts temporales sueltos `_*.*` en la raíz de `d:\Desktop\VS`.

---

## B. Qué se Usa (Trazabilidad desde Puntos de Entrada)

- **Puntos de Entrada:**
  - `backend/app/main.py`: Punto de entrada FastAPI; registra 10 routers, CORS, middlewares y montaje estático.
  - `frontend/index.html`: Punto de entrada SPA; enlaza 10 hojas CSS, 16 scripts clásicos y 1 módulo ES (`entrada.js`).

| Clasificación | Cantidad | Criterio y Evidencia de Uso |
| :--- | :--- | :--- |
| **USADO** | 42 archivos | Alcanzables directamente: `main.py`, routers FTTH activos, `index.html` y sus scripts JS/CSS core. |
| **SOLO-PRUEBAS** | 12 archivos | `backend/tests/*` (585 tests unitarios, integración y fixtures sintácticos). |
| **DOCUMENTACIÓN**| 6 archivos | `docs/ENTORNO.md`, esquemas y paletas en `docs/referencias/`. No intervienen en runtime. |
| **SCRIPT-MANUAL** | 6 archivos | `backend/scripts/*.py` (migraciones manuales, sincronización y respaldo puntual). |
| **LEGADO** | 18 archivos | Routers Carto (`ai.py`, `types.py`, `layers.py`, `maps.py`, `formats.py`), carpeta `1.4/` y suite `js/pop/`. |
| **DUPLICADO** | 2 archivos | Respaldos `.db` históricos que replican datos de `tachira_maps.db`. |
| **HUÉRFANO** | 3 archivos | `frontend/js/plantillas-visuales/Fibra_propiedades.htm`, tablas no referenciadas. |

---

## C. Dependencia del Gestor HTML v25 (`pop_gestor_v25.html`)

- **Firma digital e integridad:** SHA-256 = `33cba4318d4c5faf2c02cdf9fa55ef6d42a94e36b6094469a9e3c71352c91acc` (213,789 bytes).
- **Aparición de términos clave:**
  - `pop_gestor_v25`: 14 archivos (referenciado en `ftth-pop-papel.js`, tests, configs y docs).
  - `pop-v25-mapolt-bridge`: 3 archivos (inyectado dinámicamente por `ftth-pop-papel.js`).
  - `iframe`: Invocado en `ftth-pop-papel.js` (`<iframe src="pop_gestor_v25.html?armario=${id}">`).
  - `postMessage`: Usado para paso de mensajes y eventos de luz entre la app padre y el iframe.
  - `POP_NATIVO_EN_ARMARIO`: Definido en `backend/app/config.py` (por defecto `False`).
  - `?armario=`: Parámetro URL de inicialización de nodo en v25.

### Respuestas a Preguntas Críticas:
1. **¿Qué pantallas lo cargan hoy por defecto?** Únicamente la vista de **Armario / OLT** (`categoria === 'armario'`). Cajas NAP y Mangas **no** cargan v25; se renderizan de forma nativa.
2. **¿Algún JS lee o ejecuta código del HTML?** Sí. `ftth-pop-papel.js` inyecta dinámicamente `js/pop-v25-mapolt-bridge.js` en el contexto DOM del iframe y manipula eventos y funciones internas (`window.renderCables`, `window.syncAddModal`, etc.).
3. **¿Qué se rompería si se mueve a `frontend/referencia/` y se deja de cargar?** La gestión visual interna del Armario (racks, ODF, bandejas) fallaría inmediatamente con pantalla en blanco al abrir un armario, a menos que se active `POP_NATIVO_EN_ARMARIO=true` y se finalice la suite de `frontend/js/pop/`.
4. **¿Sigue vivo el endpoint POST `/api/elementos/{id}/conexiones-sincronizar` y quién lo llama?** **SÍ**, está implementado en `backend/app/routers/ftth_logica.py` (L1845) y lo llama exclusivamente `frontend/js/pop-v25-mapolt-bridge.js` cada vez que el usuario modifica conexiones en el v25.

---

## D. Mapa de Renderizado

| Vista | Archivo que la Renderiza Hoy | Tipo de Motor | Endpoints Principales | Estado Actual | ¿Reutiliza Motor o Duplica? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Armario / Rack** | `pop_gestor_v25.html` + `pop-v25-mapolt-bridge.js` | iframe del puente | `/api/elementos/{id}/nodo`, `.../conexiones-sincronizar` | Depende de HTML | Motor aislado v25; no reutilizado por cajas ni mangas |
| **Papel dinámico (Armario)** | `pop_gestor_v25.html` (`#dynView`) | iframe del puente | `/api/elementos/{id}/nodo` | Depende de HTML | Renderizado internamente por el motor DOM/Canvas de v25 |
| **Papel dinámico (Caja NAP)** | `frontend/js/ftth-pop-papel.js` | JS legado nativo | `/api/elementos/{id}/nodo`, `/api/cajas-nap/{id}` | Nativa completa | Reutiliza 100% el motor nativo de Manga (`renderContenedor`) |
| **Papel dinámico (Manga)** | `frontend/js/ftth-pop-papel.js` | JS legado nativo | `/api/elementos/{id}/nodo`, `/api/mangas/{id}` | Nativa completa | Reutiliza el mismo motor nativo de Caja NAP |
| **Matriz de conexiones** | `pop_gestor_v25.html` (`#treeViewList`) | iframe del puente | `/api/elementos/{id}/nodo` | Depende de HTML | Exclusivo v25 (`frontend/js/pop/vista-matriz.js` inactivo) |
| **Trazabilidad / Linterna** | `ftth-luz-global.js` + `trazabilidad_optica.py` | JS nativo unificado | `/api/trazabilidad-optica/desde-puerto` | Nativa completa | Motor global unificado para mapa, armarios, cajas y mangas |
| **Diagrama de fusiones** | `ftth-diagrama.js` + `ftth-hilos.js` | JS modal SVG | `/api/nodos/{id}/diagrama`, `/api/fusiones` | Nativa completa | Motor modal específico para empalmes hilo a hilo |
| **Splitters** | `plantillas-visuales/splitter.js` | JS plantilla modular | `/api/elementos/{id}/splitters`, `/api/tipos` | Nativa completa | Componente modular compartido para módulos 1xN y 2xN |
| **Mapa de postes y cables** | `ftth-mapa.js` + MapLibre GL | JS nativo geoespacial | `/api/puntos`, `/api/cables`, `/api/elementos` | Nativa completa | Motor geográfico MapLibre GL principal del sistema |
| **Catálogo de tipos** | `ftth-tipos.js` + `ftth_tipos.py` | JS nativo modal | `/api/tipos`, `/api/tipos/{id}` | Nativa completa | CRUD nativo sincronizado a tabla `ftth_tipos` |

---

## E. Análisis del Backend

### Routers, Tamaño y Endpoints:

| Router | Tamaño | Endpoints | Función / Estado |
| :--- | :--- | :--- | :--- |
| `ftth_logica.py` | 152.6 KB | 27 | Lógica medular de red FTTH, cables, empalmes y trazabilidad (Sobrecargado). |
| `contenedores.py` | 17.8 KB | 11 | Gestión de puertos, dispositivos internos y conexiones de contenedores. |
| `formats.py` | 11.9 KB | 3 | Importación/exportación vectorial legado (Sin llamadas frontend). |
| `ftth_tipos.py` | 10.9 KB | 4 | Catálogo de tipos de elementos y cables FTTH. |
| `ftth_elementos.py` | 9.0 KB | 5 | CRUD base de elementos de red sobre mapa. |
| `ai.py` | 6.1 KB | 2 | Endpoints mock experimentales de IA (Huérfano). |
| `ftth_carpetas.py` | 4.6 KB | 6 | Organización jerárquica de elementos en árbol de carpetas. |
| `types.py` | 3.6 KB | 4 | Tipos cartográficos Mapbox legados (Reemplazado por `ftth_tipos.py`). |
| `maps.py` | 2.6 KB | 4 | Proyectos cartográficos legados (Sin llamadas frontend). |
| `layers.py` | 2.0 KB | 4 | Capas de mapa legadas (Sin llamadas frontend). |

### Desglose Funcional de `ftth_logica.py` (3,806 líneas, 58 funciones):
1. **Bandejas y Puertos ODF/OLT (L1–L650):** Creación y borrado de bandejas, direccionamiento de puertos P1–P24, ranuras de rack.
2. **Cables y Geometrías (L651–L1320):** Cálculo de continuidad de cables, validación de longitudes y cruce de postes.
3. **Sangrado y Cortes de Fibra (L1321–L1800):** Sangrado (`sangrar_cable`), división en vanos (`dividir_cable`) y balance de tubos holgados.
4. **Sincronización de Nodos y Puente v25 (L1801–L2420):** Endpoint `/conexiones-sincronizar` y normalización de diagramas.
5. **Empalmes y Fusiones (L2421–L3150):** Algoritmos de fusión hilo a hilo, balance de atenuación dBm y persistencia SVG.
6. **Trazabilidad y Linterna (L3151–L3806):** Inyección de potencia, recorrido de saltos ópticos y cálculo fotométrico.
*Nota de Arquitectura:* Gran parte de la lógica de negocio (matemática de sangrado, fusión y validación física) se ubica en el router en vez de delegarse a `app/domain/servicios.py`.

### Base de Datos, Alembic y Variables de Entorno:
- **Esquema Real:** 20 tablas en SQLite `tachira_maps.db`. 15 tablas activas modeladas en SQLAlchemy (`ftth_*`). 5 tablas huérfanas legadas (`alembic_version`, `map_layers`, `map_object_types`, `map_projects`, `vector_tiles`).
- **Cadena Alembic:** 4 versiones (`0001_initial` -> `0002_drop_map_tables` -> `0003_carpetas_meta` -> `0004_conexion_meta`). Coincide 100% con la cabecera actual de la base de datos.
- **Variables de Entorno Detectadas (sin valores):** `DATABASE_URL`, `CORS_ORIGINS`, `MAPBOX_TOKEN`, `POP_NATIVO_EN_ARMARIO`, `ENV`, `LOG_LEVEL`.

---

## F. Análisis del Frontend

### Archivos Principales y Variables Globales:

| Archivo | Tamaño | Variables y Funciones Globales (`window.*`) |
| :--- | :--- | :--- |
| `ftth-pop-papel.js` | 146.6 KB | `window.FTTHPopPapel`, `window.FTTHLuzGlobal`, `window.FTTHTipos` |
| `ftth-mapa.js` | 128.6 KB | `window.FTTHMapa`, `window.map`, `window.currentProjectId`, `window.irAElemento` |
| `ftth-tipos.js` | 90.4 KB | `window.FTTHTipos`, `window.FTTHCableReglas` |
| `ftth-diagrama.js` | 82.5 KB | `window.FTTHDiagrama`, `window.FTTHFusiones`, `window.FTTHIconos` |
| `pop-v25-mapolt-bridge.js`| 78.5 KB | `window.MapOltV25`, `window.commOn`, `window.tryConnect`, `window.torchSanitize` |
| `ftth-fusiones.js` | 41.8 KB | `window.FTTHFusiones`, `window.FTTHDiagrama` |
| `ftth-fibra-inspector.js`| 39.7 KB | `window.FTTHFibraInspector` |

- **CSS en Uso y Redundancia:** 10 hojas de estilo en `frontend/css/` (188 KB total). Se estima un **20% de selectores obsoletos** correspondientes a clases de Mapbox GL y Carto no aplicables a MapLibre.
- **Competencia de Módulos (Arquitectura Paralela):** `frontend/js/ftth-pop-papel.js` (activo en producción) compite contra la suite ES6 moderna `frontend/js/pop/` (`entrada.js`, `vista-rack.js`, `vista-papel.js`, `vista-matriz.js`, `trazabilidad.js`). Esta última fue desarrollada para eliminar el HTML v25, pero permanece desactivada por defecto.

---

## G. Pruebas y Scripts de Utilidad

### Ejecución de Pruebas Rápidas Verificadas:
- `backend/tests/test_frontend_sintaxis.py`: **31 pruebas PASARON** en 3.56 s (valida integridad sintáctica de JS, HTML y plantillas sin abrir navegador).
- `backend/tests/test_cables.py`, `test_olt_hibrido.py`, `test_integridad.py`: **11 pruebas PASARON** en 3.76 s (validación de reglas sobre SQLite temporal en memoria).
- Total disponible en suite: 585 pruebas unitarias y de vectores (`test_reglas_vectores.py` reúne 540 casos de conectividad).

### Catálogo de Scripts de Utilidad:

| Script | Ubicación | Función | Entorno de Datos |
| :--- | :--- | :--- | :--- |
| `crear_respaldo.py` | `backend/scripts/` | Genera volcado `.db` de seguridad con timestamp | Solo Lectura |
| `actualizar_esquema.py` | `backend/scripts/` | Aplica migraciones DDL manuales | **Modifica BD Real** |
| `migrar_*.py` (varios) | `backend/scripts/` | Migración de esquemas antiguos a FTTH | **Modifica BD Real** |
| `prueba_plantilla_v25.py`| `backend/scripts/` | Valida compatibilidad JSON de plantillas v25 | Seguro / Sintaxis |
| `prueba_pop_playwright.py`| `backend/tests/herramientas/` | Test automatizado de navegador (E2E) | Requiere entorno UI |

---

## H. Propuesta de Estructura Destino (Arquitectura Recomendada)

### Matriz de Transformación:

| Ruta Actual | Ruta Propuesta | Acción | Motivo y Riesgo |
| :--- | :--- | :--- | :--- |
| `backend/app/routers/ftth_logica.py` | `backend/app/api/ftth_*.py` + `app/domain/` | Fusionar / Dividir | **Medio:** Reducir monolito de 152 KB en servicios desacoplados. |
| `backend/app/routers/{ai,types,layers,maps,formats}.py` | `backend/app/legado/` | Archivar | **Bajo:** Routers obsoletos de Carto sin clientes en frontend. |
| `frontend/pop_gestor_v25.html` | `frontend/referencia/pop_gestor_v25.html` | Archivar (Solo lectura) | **Medio-Alto:** Requiere activar y validar antes `frontend/js/pop/`. |
| `frontend/js/pop-v25-mapolt-bridge.js` | `frontend/referencia/bridge.js` | Archivar | **Medio-Alto:** Vinculado estrictamente al ciclo de vida del v25. |
| `frontend/js/pop/*` | `frontend/js/pop/*` | Mantener / Activar | **Medio:** Suite modular nativa; sustituto definitivo del iframe. |
| `1.4/` | `(Fuera del repositorio)` | Candidato a eliminar | **Bajo:** Subdirectorio huérfano con `.git` corrupto de v1.4. |
| `backend/tachira_maps_respaldo_*.db` | `data/respaldos/` (fuera del repo) | Mover | **Bajo:** Archivos pesados binarios que no deben residir en git. |
| `frontend/js/plantillas-visuales/Fibra_propiedades.htm`| `frontend/referencia/` | Archivar | **Bajo:** HTML suelto sin referencias en runtime. |

### Secuencia Segura de Migración (Paso a Paso):
1. **Fase 1 (Saneamiento exterior):** Mover respaldos `.db` a un directorio `data/respaldos/` y purgar la carpeta residual `1.4/`. No altera el código.
2. **Fase 2 (Desacoplamiento de routers legados):** Retirar `include_router` de `ai.py`, `types.py`, `layers.py`, `maps.py` y `formats.py` en `main.py`. Moverlos a `backend/app/legado/`.
3. **Fase 3 (Extracción de Servicios de Dominio):** Mover algoritmos de cálculo de `ftth_logica.py` hacia `backend/app/domain/servicios.py` manteniendo los endpoints intactos.
4. **Fase 4 (Activación de POP Nativo y Retiro de v25):** Configurar `POP_NATIVO_EN_ARMARIO=True`, completar el cableado de eventos en `frontend/js/pop/entrada.js`, verificar paridad de matriz de conexiones y archivar `pop_gestor_v25.html` en `frontend/referencia/`.

---

## I. Riesgos Técnicos y Preguntas Abiertas

1. **Paridad Funcional de la Matriz en POP Nativo:** La vista de matriz en `pop_gestor_v25.html` cuenta con lógica completa de interconexión. El prototipo `frontend/js/pop/vista-matriz.js` debe ser probado exhaustivamente antes de apagar el v25.
2. **Tablas Cartográficas Legadas en SQLite:** Las tablas `map_layers`, `map_object_types`, `map_projects` y `vector_tiles` ocupan espacio en `tachira_maps.db`. ¿Se autoriza generar una migración Alembic `0005_purgar_tablas_carto` para su eliminación definitiva?
3. **Eliminación de la Carpeta Residual `1.4/`:** Contiene metadatos de un repositorio Git anterior. Se recomienda confirmación explícita para su supresión física del disco.
