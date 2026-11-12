# Estructura del Proyecto Map OLT

Este documento describe la arquitectura de carpetas del proyecto Map OLT tras la reorganización de estructura y la auditoría y restauración de routers en uso.

---

## 1. Árbol de Directorios del Proyecto

```text
MapOLT/
├── backend/
│   ├── alembic.ini                   # Configuración de migraciones Alembic
│   ├── app/
│   │   ├── api/                      # Endpoints HTTP FastAPI (antes routers/)
│   │   │   ├── ai.py                 # API de análisis asistido y salud
│   │   │   ├── contenedores.py       # API de contenedores (cajas, mangas, armarios)
│   │   │   ├── formats.py            # Importación y exportación GeoJSON/Shapefile
│   │   │   ├── ftth_carpetas.py      # Jerarquía de carpetas
│   │   │   ├── ftth_elementos.py     # CRUD de elementos sobre mapa
│   │   │   ├── ftth_logica.py        # Núcleo FTTH (cables, empalmes, trazabilidad)
│   │   │   ├── ftth_tipos.py         # Catálogo de tipos FTTH
│   │   │   ├── layers.py             # Capas vectoriales del visor
│   │   │   ├── maps.py               # Gestión de proyectos cartográficos
│   │   │   └── types.py              # Tipos cartográficos base
│   │   ├── config.py                 # Configuración del servidor y flags
│   │   ├── database.py               # Sesión y motor SQLAlchemy
│   │   ├── domain/                   # Lógica pura de negocio y reglas ópticas
│   │   │   ├── errores.py            # Jerarquía de excepciones de dominio
│   │   │   ├── reglas.py             # Validación de conexiones y acoples
│   │   │   ├── reglas_conexion.json  # Matriz de compatibilidad de puertos
│   │   │   ├── servicios.py          # Servicios de dispositivos y conexiones
│   │   │   └── trazabilidad_optica.py# Motor de cálculo y linterna óptica
│   │   ├── esquema.py                # DDL aditivo y revisiones
│   │   ├── main.py                   # Punto de entrada de la aplicación FastAPI (59 rutas)
│   │   ├── models/                   # Modelos de datos SQLAlchemy
│   │   │   ├── ftth_logica.py        # Modelos lógicos de fibra, cables y fusiones
│   │   │   ├── ftth_models.py        # Modelos físicos de red FTTH
│   │   │   └── spatial.py            # Modelos geoespaciales base
│   │   └── static/                   # Montaje para archivos estáticos (.gitkeep)
│   ├── migrations/                   # Cadena de versiones Alembic (0001 a 0004)
│   ├── scripts/                      # Utilidades manuales y scripts de diagnóstico
│   │   └── README.md                 # Guía de scripts (cuáles tocan BD real y cuáles no)
│   ├── tachira_maps.db               # Base de datos SQLite real de desarrollo (CONGELADA)
│   └── tests/                        # Suite de pruebas automatizadas Pytest
│       ├── conftest.py               # Configuración global y BD sintética de pruebas
│       ├── e2e/                      # Pruebas End-to-End con Playwright
│       │   ├── herramientas/         # Generadores de vectores y runner E2E
│       │   └── test_etapa5_ui.py     # Verificación de proyectos, tipos y nodos
│       ├── integracion/              # Pruebas de integración con BD de prueba
│       │   ├── test_cables.py
│       │   ├── test_integridad.py
│       │   ├── test_olt_hibrido.py
│       │   └── test_trazabilidad_multisalto.py
│       ├── unit/                     # Pruebas unitarias y de guardia sintáctica
│       │   ├── test_frontend_llama_rutas_existentes.py # Guardia: frontend vs OpenAPI
│       │   ├── test_frontend_sintaxis.py
│       │   └── test_referencia_no_se_carga.py
│       └── vectores/                 # Pruebas de matriz de conectividad (540 casos)
│           ├── test_reglas_vectores.py
│           └── vectores_reglas.json
├── data/                             # Bases de datos locales de prueba (ignorado por Git)
├── docs/                             # Documentación técnica organizada
│   ├── arquitectura/                 # Guías de diseño, backend y entorno
│   ├── informe/                      # Informes, OpenAPI, auditoría CSV y capturas
│   ├── paridad/                      # Comparativas visuales de paridad
│   └── referencias/                  # Tablas de colores y especificaciones de fibra
├── frontend/                         # Aplicación Web SPA
│   ├── css/                          # Hojas de estilo modulares
│   ├── index.html                    # Página principal SPA
│   ├── js/                           # Scripts organizados por dominio
│   │   ├── app.js                    # Inicialización y mapa base
│   │   ├── catalogo/                 # Catálogo y plantillas de hardware
│   │   │   ├── ftth-tipos.js         # Gestor de tipos y reglas de cable
│   │   │   └── plantillas-visuales/  # Plantillas visuales de splitters y fibras
│   │   ├── diagrama/                 # Diagramas modales de empalmes y fusiones
│   │   │   ├── ftth-diagrama.js      # Lienzo y diagrama general de fusiones
│   │   │   ├── ftth-fibra-inspector.js
│   │   │   ├── ftth-fusiones.js      # Gestión de empalmes hilo a hilo
│   │   │   └── ftth-hilos.js         # Selector y tabla de hilos
│   │   ├── ftth-cable-reglas.js      # Reglas de compatibilidad de cableado
│   │   ├── ftth-carpetas.js          # Árbol de carpetas del mapa
│   │   ├── ftth-colores.js           # Paletas de colorimetría de fibra
│   │   ├── ftth-flags.js             # Flags de comportamiento en runtime
│   │   ├── ftth-iconos.js            # SVG e iconografía FTTH
│   │   ├── ftth-plantillas.js        # Registro de plantillas visuales
│   │   ├── ftth-pop-papel.js         # [CONGELADO] Motor nativo caja/manga y anfitrión v25
│   │   ├── ftth-proyectos.js         # Selector y creador de proyectos
│   │   ├── mapa/                     # Controlador geográfico
│   │   │   └── ftth-mapa.js          # Control de capas, postes y cables MapLibre GL
│   │   ├── pop/                      # [CONGELADO] Módulos ES POP Nativo alternativo
│   │   ├── pop-v25-mapolt-bridge.js  # [CONGELADO] Puente de sincronización iframe v25
│   │   └── trazabilidad/             # Trazabilidad óptica y linterna
│   │       └── ftth-luz-global.js    # Inyección de señal y trazabilidad global
│   ├── pop_gestor_v25.html           # [CONGELADO] Gestor monolítico v25 de Armario
│   └── referencia/                   # Archivos auxiliares solo lectura (NO se cargan)
│       ├── Fibra_propiedades.htm
│       └── README.md
└── README.md                         # Índice principal del repositorio
```

---

## 2. Aclaración Crítica: Routers Activos en `backend/app/api/`

Los 5 routers `maps.py`, `types.py`, `layers.py`, `formats.py` y `ai.py` **NO son legados ni archivables en este momento**:
- `ftth-proyectos.js` requiere activamente `/api/v1/maps/projects` para listar y crear proyectos; sin este endpoint, el selector de proyectos queda inoperativo y no se asocia `window.currentProjectId`.
- El catálogo de tipos (`ftth-tipos.js`) requiere un proyecto activo seleccionado para consultar y materializar plantillas (`/api/tipos/{categoria}`).
- `app.js` utiliza `/api/v1/formats/export/{format}` para la descarga de capas geográficas.

Por ende, residen en `backend/app/api/` y forman parte del contrato OpenAPI activo (59 rutas). Queda pendiente para fases posteriores unificar o migrar la gestión de proyectos y formatos bajo endpoints nativos `/api/proyectos`.

---

## 3. Archivos Congelados y Justificación

| Archivo | Estado | Justificación |
| :--- | :--- | :--- |
| `backend/tachira_maps.db` | **CONGELADO** | Base de datos SQLite real de desarrollo. No debe modificarse directamente por reorganizaciones estructurales ni commitearse en Git. |
| `frontend/pop_gestor_v25.html` | **CONGELADO** | Monolito de 213.8 KB con SHA-256 `33cba4318d4c5faf2c02cdf9fa55ef6d42a94e36b6094469a9e3c71352c91acc`. Sirve como motor visual exclusivo para la gestión de Armarios/Racks OLT mientras se completa la transición a POP Nativo. |
| `frontend/js/pop-v25-mapolt-bridge.js` | **CONGELADO** | Puente JS (78.5 KB) inyectado dinámicamente dentro del iframe de `pop_gestor_v25.html`. Conecta eventos del DOM v25 con la API `/conexiones-sincronizar`. |
| `frontend/js/ftth-pop-papel.js` | **CONGELADO** | Archivo multifunción (146.6 KB): actúa como anfitrión del iframe para armarios y a su vez contiene el motor Canvas/DOM nativo para Cajas NAP y Mangas. |
