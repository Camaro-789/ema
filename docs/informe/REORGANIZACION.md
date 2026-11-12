# Registro de Reorganización Estructural de Map OLT

**Fecha:** 11 de Noviembre de 2026  
**Rama de Trabajo:** `reorganizacion-estructura`  
**Objetivo:** Reorganización limpia de carpetas por dominios, higiene de artefactos y restauración de routers en uso sin alterar el comportamiento en ejecución.

---

## 1. Tabla de Transformación de Rutas (`ruta_anterior` ➔ `ruta_nueva`)

| Ruta Anterior | Ruta Nueva | Tipo de Movimiento / Justificación |
| :--- | :--- | :--- |
| `backend/tachira_maps_respaldo_*.db` | `D:\Backups\MapOLT\` | Respaldo externo fuera del repo |
| `1.4/` (submódulo/git residual) | `D:\Backups\MapOLT\archivado_20261111\1.4\` | Archivado fuera del repo |
| `backend/_dto_test.db`, `ftth.db`, `...` | `data/` (ignorado por Git) | Aislamiento de bases temporales |
| `backend/app/routers/` (todos los routers) | `backend/app/api/` | `git mv` a directorio unificado de API |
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
| `frontend/js/ftth-mapa.js` | `frontend/js/mapa/ftth-mapa.js` | `git mv` |
| `frontend/js/ftth-tipos.js` | `frontend/js/catalogo/ftth-tipos.js` | `git mv` |
| `frontend/js/plantillas-visuales/` | `frontend/js/catalogo/plantillas-visuales/` | `git mv` |
| `frontend/js/ftth-diagrama.js` | `frontend/js/diagrama/ftth-diagrama.js` | `git mv` |
| `frontend/js/ftth-fusiones.js` | `frontend/js/diagrama/ftth-fusiones.js` | `git mv` |
| `frontend/js/ftth-hilos.js` | `frontend/js/diagrama/ftth-hilos.js` | `git mv` |
| `frontend/js/ftth-fibra-inspector.js` | `frontend/js/diagrama/ftth-fibra-inspector.js` | `git mv` |
| `frontend/js/ftth-luz-global.js` | `frontend/js/trazabilidad/ftth-luz-global.js` | `git mv` |

---

## 2. Diagnóstico y Restauración de Routers de API

- **Problema Detectado:** En la Etapa 2 se consideraron erróneamente como "legados" los routers `maps.py`, `types.py`, `layers.py`, `formats.py` y `ai.py`. Esto inhabilitó la creación de proyectos y la carga de tipos de objetos porque:
  1. `frontend/js/ftth-proyectos.js` invoca `GET /api/v1/maps/projects` para poblar el selector y `POST /api/v1/maps/projects` para crearlos. Al retornar 404, `window.currentProjectId` no se inicializaba.
  2. Los tipos de objetos de red (`/api/tipos/{categoria}`) filtran y requieren la existencia de un `currentProjectId` activo.
  3. `frontend/js/app.js` invoca `/api/v1/formats/export/{format}` para la descarga de capas.
- **Acción Correctiva:** Se retornaron los 5 routers a `backend/app/api/` con `git mv` y se re-registraron en `backend/app/main.py`.
- **Resultado:** El esquema OpenAPI cuenta con exactamente **59 rutas activas**, siendo 100% idéntico a `docs/informe/openapi_antes.json`.
- **Eliminación de carpeta:** La carpeta transitoria `backend/app/legado/` fue completamente suprimida al quedar vacía.

---

## 3. Auditoría de Llamadas Frontend vs OpenAPI (`llamadas_frontend.csv`)

Se escaneó la totalidad de scripts y archivos HTML de `frontend/` mediante expresiones regulares y análisis sintáctico, registrándose en [docs/informe/llamadas_frontend.csv](file:///d:/Desktop/VS/ema/docs/informe/llamadas_frontend.csv):
- **Total llamadas detectadas:** 75 invocaciones frontend distintas hacia endpoints `/api/...`.
- **Coincidencia con OpenAPI:** 73 llamadas coinciden con rutas registradas y en ejecución.
- **Llamadas a rutas no existentes (Reporte de Auditoría):**
  1. `frontend/js/mapa/ftth-mapa.js`: `GET /api/elementos/${elemId}/historial` (L2562).
  2. `frontend/js/mapa/ftth-mapa.js`: `GET /api/elementos/${elemId}/fotos` (L2592).
  *Nota técnica:* Estas dos llamadas corresponden a pestañas secundarias en el modal de propiedades del elemento. En el frontend están encapsuladas con bloques `try/catch` que muestran mensajes por defecto ("Sin historial", "Sin fotos adjuntas") cuando el endpoint responde 404.

---

## 4. Pruebas de Guardia y Pruebas Reales con Playwright

1. **Prueba de Guardia Sintáctica y Rutas:**
   - [backend/tests/unit/test_frontend_llama_rutas_existentes.py](file:///d:/Desktop/VS/ema/backend/tests/unit/test_frontend_llama_rutas_existentes.py): Extrae automáticamente las rutas `/api` de los archivos JS del frontend y valida que coincidan con el esquema OpenAPI de 59 rutas, tolerando variables `{param}` y documentando los stubs futuros.
2. **Prueba Real Playwright con Capturas:**
   - Ejecutada sobre una COPIA de la base real en `data/tachira_maps_playwright_test.db` sin tocar jamás la base real.
   - Capturas generadas en `docs/informe/`:
     - `01_lista_proyectos.png`: Selector poblado con los proyectos existentes.
     - `02_proyecto_creado.png`: Creación exitosa del proyecto *"Proyecto Playwright Test"*.
     - `03_proyecto_abierto.png`: Apertura del proyecto *"Proyecto San Cristóbal Centro"* (ID 4).
     - `04_catalogo_tipos.png`: Apertura de la ventana modal de tipos de objetos y carga de la tabla de plantillas.
     - `05_caja_nap.png`: Apertura de Caja NAP `#137` con motor Canvas/DOM nativo.
     - `06_manga.png`: Apertura de Manga `#144` con motor nativo compartido.
     - `07_armario_iframe.png`: Apertura de Armario `#97` con el iframe de `pop_gestor_v25.html`.

---

## 5. Resultados de Pruebas (Suite Completa)

| Prueba / Guardia | Cantidad | Resultado | Duración |
| :--- | :--- | :--- | :--- |
| **Pytest Backend (Unit + Integración + Vectores)** | 589 pruebas | ✅ **100% PASADAS** | 6.40 s |
| **Prueba E2E Playwright de UI** | 8 verificaciones de extremo a extremo | ✅ **100% PASADAS** | 12.5 s |
| **Guardia de no carga de `referencia/`** | 1 prueba unitaria | ✅ **PASADA** | < 0.1 s |
| **Guardia de rutas existentes frontend** | 1 prueba unitaria | ✅ **PASADA** | 1.84 s |

---

## 6. Integridad Criptográfica de Archivos Intocables

- **`frontend/pop_gestor_v25.html`:** SHA-256 = `33cba4318d4c5faf2c02cdf9fa55ef6d42a94e36b6094469a9e3c71352c91acc` (IDÉNTICO).
- **`backend/tachira_maps.db` (real):** SHA-256 = `fd3161785b9dc15dad900a37d09073b0d50c71c1aca187446bd5417a7a540f03` (IDÉNTICO).
- **Archivos bridge y pop-papel:** `frontend/js/pop-v25-mapolt-bridge.js` y `frontend/js/ftth-pop-papel.js` permanecieron en sus rutas originales y con su lógica intacta.
