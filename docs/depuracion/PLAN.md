# Fase de depuración y estabilización

Objetivo: que lo que ya existe funcione bien, sin agregar módulos nuevos de
OZmap. Primero se mide, luego se corrige y solo después se elimina código.

## Regla de trabajo

1. No borrar motores congelados sin un smoke test que demuestre paridad.
2. Cada cambio debe pasar:
   - `python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"`
   - `cd ui && npm.cmd run build`
   - `python backend/tests/e2e/herramientas/smoke_motores.py ...`
3. Las capturas se guardan en `docs/depuracion/smoke/`.

## Línea base (smoke de motores)

El smoke abre con datos reales de la BD sintética:

- mapa
- armario (motor nativo)
- caja NAP
- manga
- cable (inspector React)
- diagrama
- clientes

### Encontrado y corregido en el primer pase

- **Stack overflow al cerrar la linterna/traza**: `closeTrace -> apagar ->
  actualizarVentanaTorch -> closeTrace`. Se agregó guard de reentrada en
  `ftth-luz-global.js` y en el puente de islas.
- **Selector de proyectos**: `ftth-proyectos.js` asumía siempre un array; un
  401 producía `projects.forEach is not a function`. Ahora valida `res.ok` y
  `Array.isArray`.

## Backlog de depuración

### P0 — Funcionamiento y confianza

- [x] Stack overflow de linterna/traza.
- [x] Error del selector legacy de proyectos.
- [x] Quitar botones sin handler:
  - “Exportar PDF” del diagrama.
  - “Seleccionar”, “Deshacer”, “Rehacer” del diagrama.
- [x] Quitar paneles estáticos:
  - “Historial” del diagrama (decía “Diagrama creado”).
  - “Pendientes” del diagrama (tareas fijas).
- [x] Quitar módulos de mentira:
  - “Grupos” y “Backups” (solo toast).
  - “Pendientes/Fallas/Tareas” (localStorage) y su modal legacy.
  - Enlaces a “Plantillas” y “Perfiles” desde el flyout (los tabs reales
    siguen dentro de Personalización).
- [x] Un solo panel de capas:
  - Se retiró la isla React duplicada (`LayersTreeIsland`), que había perdido
    el drag & drop y compartía el toggle de cajas/mangas.
  - Queda el panel legacy `#folders-panel`, que conserva arrastrar/soltar y
    visibilidad por carpeta.
  - Se eliminó el botón “Visibilidad de Capas” que abría por error el menú de
    mapas base.
- [x] “Exportar red” ahora exporta la red real desde la base
  (`/api/export/red`, GeoJSON/KML/CSV).
- [ ] “Importar” sigue siendo una capa temporal; se renombró a “Importar capa”
  para no prometer persistencia.
- [x] Borrador persistente de objetos pendientes:
  - Postes/cables pendientes se guardan en `localStorage` por proyecto.
  - Al recargar se restauran y se pueden guardar.
  - Si un guardado falla, el objeto y su borrador se conservan para reintentar.
  - Se evita duplicar la restauración si `init()` corre dos veces.
- [x] Si el proyecto no tiene cables, el selector de “Agregar cable” lo dice
  explícitamente (“créalo primero en el mapa”) en vez de mostrar una lista vacía.
- [x] Tests de integración que dependían de datos históricos de la BD real
  ahora se omiten si el operador borró ese escenario (fibras 439/144).

### P1 — Motores y contratos

- [x] Smoke funcional de motores:
  - se crea un splitter real en caja y manga,
  - se abre el motor,
  - se guarda/cierra,
  - se reabre y se verifica que el splitter persiste.
- [x] Bug corregido: `tipoIdActual is not defined` en `ftth-pop-papel.js`
  rompía el panel de propiedades y el guardado de caja/manga.
- [x] Armario funcional:
  - Conexión OLT ↔ splitter creada y visible en el DTO (3 → 4 conexiones).
  - Posición del splitter guardada y verificada al recargar.
- [x] Flujo de cable validado sobre una copia de la BD real:
  - caja + armario + cable con extremos A/B y poste intermedio,
  - el cable aparece en `hilos_que_terminan` del nodo,
  - el diagrama lógico muestra el cable y sus 12 hilos,
  - el motor de caja muestra la tarjeta “CABLE PRUEBA DIAGRAMA”.
- [ ] Probar la interacción de conexión desde la UI del armario (arrastrar o
  pulsar puertos) además de la API.

### Diagnóstico de cables vacíos en diagramas

El diagrama solo lista cables que ya existen en el proyecto y que:

1. tienen un extremo anclado al nodo, o
2. pasan por el poste del nodo.

“Agregar cable” **no crea** un cable: ancla un cable que ya existe en el mapa.
Si el proyecto no tiene cables (por ejemplo, después de borrar todos los
elementos de `sasa`), el selector debe decir “crea primero un cable en el mapa”.
Esto ya se muestra así.
- [ ] Documentar qué motor está activo por categoría y eliminar el fallback
  iframe cuando la paridad esté probada.
- [x] Un solo selector de proyectos: se eliminó `ftth-proyectos.js` y el
  `<select>` oculto. `ProjectManagerIsland` es la única fuente y expone
  `window.currentProjectId` / `currentProjectName`.
- [ ] Consolidar CSS legado por pantalla, no de golpe.

### P2 — Backend y deuda

- [x] Retirar routers sin uso (`ai`, `layers`, `types`) y actualizar el guard
  de rutas (94 → 80 en esta rama).
- [ ] Reducir `ftth_logica.py` por contextos.
- [ ] Limpiar tablas legacy vacías.
- [x] Fotos vacías: se ocultó la pestaña Fotos del inspector de armario
  (antes mostraba un uploader sin persistencia) y se eliminó CSS muerto de
  timeline/pendientes en `diagrama.css`.
- [ ] Fotos reales: si se deciden implementar, hacerlas con almacenamiento y
  permisos de verdad; si no, retirar también el endpoint `/fotos`.

## Estado

- Rama: `depuracion`
- Fase 5 (reportes) quedó guardada en `wip-fase5-reportes` para retomarla
  cuando se decida.

### Postes duplicados

- El guard anti-doble-disparo solo filtraba el clic global; cada capa pod�a
  crear un poste. Ahora un clic se procesa una sola vez.
- Por defecto, una colocaci�n crea UN objeto. El modo ilimitado solo act�a
  si el usuario lo elige expl�citamente.

### Limpieza de postes de `sasa` (BD real)

- Script: `backend/scripts/limpiar_postes_proyecto.py` (simulaci�n por defecto,
  `--si` aplica y hace respaldo autom�tico).
- Borra todos los postes del proyecto, sus filas hijas y las referencias
  colgantes; adem�s elimina la fila de `ftth_secuencias` de `poste`, de modo que
  el siguiente poste vuelve a empezar en 1.
- Aplicado sobre `sasa` (id 5): 12 postes borrados, 0 restantes.
- Verificado sobre una copia: 3 postes creados como #1, #2, #3 ? borrados ? 0.

### Auditor�a funcional Fase A (2026-12-10)

- Script: `backend/tests/e2e/herramientas/auditoria_faseA.py`.
- Evidencia: `docs/depuracion/auditoria_faseA/INFORME.md` + capturas.
- Resultado: 42 PASS, 0 fallos de calidad, 7 brechas esperadas de paridad.
- Se ejecut� sobre una copia de la BD real; la BD real no se toc�.
- Plan consolidado: `docs/PLAN_OZMAP.md`.

### Cierre de pendientes Fase A (2026-12-10)

- Conexion OLT <-> splitter probada DESDE LA UI del armario nativo:
  `backend/tests/e2e/herramientas/smoke_armario_ui.py` (PON 1 + IN, persistida).
- Fallback iframe del armario: se conserva desactivado por defecto y se retira
  en la Fase F. Motivos en `docs/arquitectura/MOTORES_POR_CATEGORIA.md`.
- Motores activos por categoria documentados en el mismo archivo.

CORRECCION: el fallback iframe del armario YA NO EXISTE. pop_gestor_v25.html y
pop-v25-mapolt-bridge.js fueron eliminados en e892b62, y ftth-pop-papel.js
redirige armario al motor nativo. Queda deuda: funciones muertas del camino
iframe dentro de ftth-pop-papel.js, a retirar en Fase F.

### Fase B - Reportes integrados (2026-12-10)

- Se integro la rama wip-fase5-reportes (backend/app/api/reportes.py +
  ReportesIsland) resolviendo conflictos con depuracion.
- El contrato OpenAPI subio de 81 a 89 rutas (actualizado en AGENTS.md y test).
- Verificado en vivo: resumen, ocupacion, capacidad, cobertura, salud de red y
  descarga CSV. Capturas en docs/depuracion/reportes_faseB/.
- Pendiente: importacion persistente, reportes programados, Excel nativo y KPIs
  avanzados en el Dashboard.

### Fase B - Importacion persistente (2026-12-10)

- Nuevo endpoint POST /api/v1/formats/importar-red: valida tipo/categoria,
  deduplica por coordenada/nombre y crea elementos reales.
- Nueva isla ImportarRedIsland y boton "Importar a red".
- Verificado en vivo: KML de 1 punto -> 1 elemento, nombre persistido.
  Capturas en docs/depuracion/importacion_red/.
- Contrato OpenAPI: 89 -> 90 rutas.
- Pendiente: mapeo manual de columnas, reportes programados/Excel y KPIs.

### Fase B cerrada (2026-12-10)

- Reportes: Excel XLSX, programados (diaria/semanal/mensual) y KPIs en Dashboard.
- Importacion: mapeo manual de columnas CSV (lat/lon/nombre), deduplicacion y persistencia.
- Verificado: backend tests + build + capturas en docs/depuracion/reportes_faseB/
  y docs/depuracion/importacion_red/.

### Fase C - nucleo de operaciones de campo (2026-12-10)

- Tablas: ftth_cuadrillas y ftth_ordenes_trabajo (migracion 0009).
- API /api/operaciones: cuadrillas, ordenes, estados, SLA, checklist y evidencias.
- UI OperacionesIsland: ordenes, cuadrillas y tablero de cumplimiento.
- Verificado en vivo: crear cuadrilla, crear orden, checklist, en curso, evidencia
  y completada. Capturas en docs/depuracion/operaciones_faseC/.
- Pendiente: agenda/calendario visual, firma digital, PWA offline y permisos finos.

### Fase C - cierre (2026-12-10)

- Permisos de escritura por rol en operaciones (admin/ingeniero/supervisor/tecnico).
- Agenda visual por fecha, firma digital en canvas y endpoint de firma.
- Verificado en vivo: docs/depuracion/operaciones_faseC/.
- Pendiente: PWA offline.

### Fase D - OLT/ONT (2026-12-10)

- Contrato OltAdapter + adaptador simulado.
- Tablas ftth_olt_onus y ftth_olt_alarmas (migracion 0011) con tenant_id.
- API /api/olt: adaptadores, sincronizar, ONUs, alarmas, aprovisionar, reconocer, resumen.
- UI OltIsland y rail OLT/ONT.
- Verificado en vivo: docs/depuracion/olt_faseD/.
- Pendiente: adaptadores reales Huawei/ZTE/Nokia/Fiberhome y baja de ONU.

### Fase E - escala y multiempresa (2026-12-10)

- Paginacion limite/offset en ordenes.
- tenant_id en operaciones y OLT, con filtrado por usuario.
- Documento docs/arquitectura/ESCALA_Y_MULTITENANT.md.
- Pendiente: PostGIS/PostgreSQL, tiles, tenant en todas las tablas y permisos por proyecto.

### Fase F - limpieza (2026-12-10)

- Retiradas funciones muertas del iframe v25 en ftth-pop-papel.js.
- entrada.js ya no consulta pop_nativo_en_armario.
- Smoke de motores (armario, caja, manga, cable, diagrama) en verde.
- Pendiente: consolidar CSS/tokens y eliminar onclick del host legacy.

### Pendientes implementados (2026-12-11)

- PWA: manifest, service worker, banner offline y cola de estado/checklist en
  localStorage. Verificado con recarga sin red y sincronizacion al volver.
  Capturas en docs/depuracion/pwa_offline/.
- OLT: adaptador HTTP generico configurable y baja de ONU.
- Tenant_id en reportes programados (migracion 0013).
- PostGIS: docker-compose.postgis.yml + docs/arquitectura/postgis/ listos para
  levantar PostgreSQL/PostGIS; migracion de coordenadas pendiente.

### Tenant en la raiz (2026-12-11)

- tenant_id en map_projects y ftth_elementos (migracion 0014).
- Helpers app/tenant.py y filtros en proyectos, elementos, tipos, carpetas,
  exportacion, importacion, clientes y reportes.
- Test test_tenant.py: tenant 1 no ve proyecto/elemento de tenant 2.
- Pendiente: defensa en profundidad en tablas hijas y panel de empresas.

### CSS armario consolidado (2026-12-11)

- Retirados frontend/css/armario-props.css (13.4 KB) y
  frontend/js/pop/ftth-armario-props.js (44 KB).
- La isla React ArmarioPropsIsland es la unica ruta; smoke y captura
  antes/despues identicos.
- Evidencia: docs/depuracion/armario_css/RESULTADO.md
- CSS total: 309,532 -> 296,090 bytes.

### CSS personalizacion consolidado (2026-12-11)

- Retirados frontend/css/personalizacion-pro.css (10.7 KB) y
  frontend/js/catalogo/ftth-personalizacion.js (742 lineas).
- PersonalizacionIsland es la unica ruta; smoke y captura antes/despues identicos.
- CSS acumulado: 309,532 -> 285,434 bytes (-7.8%).
- Evidencia: docs/depuracion/personalizacion_css/RESULTADO.md

### CSS tipos consolidado + style.css limpio (2026-12-11)

- Retirado frontend/css/tipos-pro.css (37 KB); ftth-tipos.js se conserva por sus helpers.
- Reglas del toast global movidas a style.css.
- Detectada y retirada una cola UTF-16 no aplicable en style.css (6,314 bytes);
  el archivo queda UTF-8 limpio, sin bytes NUL.
- CSS acumulado: 309,532 -> 244,214 bytes (-21.1%).
- Evidencia: docs/depuracion/tipos_css/RESULTADO.md

### Correccion adicional (2026-12-11)

- Ocultado el modal legacy de tipos (#ftth-tipos-modal) para evitar la pantalla negra.
- Sustituido el onclick inline del flyout por un listener delegado en islands-entry.
- Verificado con clics reales en docs/depuracion/tipos_css/delegado/.

### Catalogo hibrido OLT/ODF (2026-12-11)

- La isla de Tipos recupera el selector de modelo preconfigurado.
- OLT: modo compacto (PON por puerto) y modular (editor de slots); presets
  Huawei, ZTE, V-SOL, HSGQ, C-Data y ZTE C600.
- ODF: presets 12/24/36/48/72/96/144 y conector SC/APC, SC/UPC, LC/APC, LC/UPC.
- Verificado en vivo: docs/depuracion/presets_olt_odf/.
