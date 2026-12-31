# Deuda técnica: plan de fases

> **Documento histórico:** refleja el estado y las cifras de la fecha indicada.
> El estado vigente está en `ARQUITECTURA_FINAL.md`, `MOTORES_POR_CATEGORIA.md`
> y las guardias de `backend/tests/unit/test_sin_basura_arquitectura.py`.
>
> **Fecha:** 2026-12-19
> **Objetivo:** reducir deuda técnica sin romper contratos ni motores congelados.
> Cada fase se entrega con pruebas y build en verde.

## Estado de migraciones pendientes (aclaración)

- **Base de datos (Alembic):** al día en `0024_orden_carpetas`. No hay migración
  pendiente en el código; `app.main` aplica `upgrade head` al arrancar.
- **Migración Strangler Fig del host legacy a islas/tokens (Fase F):** completada
  en la Fase 3 (geometría de fibra compartida + limpieza de `host-legacy.js`);
  motores congelados intactos.
- **PostgreSQL/PostGIS (Fase E):** instancia real pendiente por infraestructura
  (el kit y la guía están en `docs/arquitectura/postgis/README.md`). La Fase 4A
  ya usa `ST_Intersects(geom, …)` + índice GiST cuando detecta PostGIS y deja
  fallback equivalente en SQLite.

## Fase 1 — Modularización base y red de seguridad (completada)

1. **Fuente única de categorías del mapa**
   - Nuevo `frontend/js/mapa/ftth-categorias.js` (`window.FTTHCategoriasMapa`):
     listas `poste`, `cajaManga`, `otrosNodos` y helpers `esPoste`,
     `esCajaManga`, `filtroEn`, `filtroFuera`.
   - `ftth-mapa.js` y `ftth-carpetas.js` lo consumen; se eliminaron las listas
     fallback duplicadas en Carpetas.
   - `FTTHMapa.categorias` se mantiene como alias de compatibilidad.
2. **Motor de pulsos extraído**
   - Nuevo `frontend/js/mapa/ftth-pulsos.js` (`FTTHPulsosMapa.crear`):
     `requestAnimationFrame` único, dos ondas por latido, limpieza automática,
     **tope de 24 pulsos activos** (descarta el más antiguo).
   - `ftth-mapa.js` conserva solo adaptadores de dominio y los contratos usados
     por trazado y ruta de fibra.
3. **E2E automatizables**
   - Nuevo `backend/scripts/run_e2e_smoke.py`: crea copia sintética temporal,
     levanta Uvicorn en puerto libre, ejecuta la suite E2E en orden seguro y
     limpia todo.
   - `.github/workflows/ci.yml` añade el job `e2e-smoke` (Python 3.12 + Playwright
     Chromium + build de islas) además de los gates existentes.

## Fase 2A — Capas y OTDR extraídos (completada)

`ftth-mapa.js` bajó de ~3.860 a ~3.150 líneas manteniendo `window.FTTHMapa`:

- **`frontend/js/mapa/ftth-capas.js`** (`FTTHCapasMapa`): definición de todas las
  capas base (`ftth-ductos-layer`, cables implantados/no implantados,
  `ftth-puntos-layer`, `ftth-estado-halo-layer`, `ftth-cajas-mangas-layer`) y
  capas de símbolos/etiquetas (`ftth-postes-layer`, `ftth-labels-layer`,
  `ftth-cajas-mangas-labels-layer`), con `asegurarCapasBase` y
  `asegurarCapasEtiquetas(map, srcId, alListo)`.
- **`frontend/js/mapa/ftth-otdr.js`** (`FTTHOtdrMapa.crear(deps)`): cálculo
  topológico OTDR, localización de falla, capas de marca, pulso rojo, limpieza
  y modal de cable; inyecta `getMap`, `getFeatures`, `parseInstProps` e
  `getIslands` desde `ftth-mapa.js`.
- `ftth-mapa.js` conserva los wrappers públicos (`calcularEventoOTDR`,
  `localizarEventoOTDR`, `limpiarEventoOTDR`, `obtenerCablesDeNodo`,
  `abrirHerramientaOTDRGlobal`, `abrirModalOtdrCable`) y la orquestación
  (`_ensureFTTHLayers`, `_bindLayerInteractions`).
- **Interacciones deduplicadas:** `_bindLayerInteractions` ahora registra cada
  par `(mapa, capa)` una sola vez mediante `WeakMap<map, Set<layerId>>`,
  evitando listeners repetidos cuando se recargan elementos.
- Orden de carga en `index.html`: `ftth-categorias.js` → `ftth-capas.js` →
  `ftth-pulsos.js` → `ftth-otdr.js` → `ftth-mapa.js`.

## Fase 2B — Trazado y selección extraídos (completada)

`ftth-mapa.js` bajó de ~3.150 a ~2.830 líneas conservando `window.FTTHMapa` y
los IDs de capas/fuentes:

- **`frontend/js/mapa/ftth-trazado.js`** (`FTTHTrazadoMapa.crear(deps)`):
  helpers de estado de trazado (`_recordarPaso`, `_recordarPoste`), avisos de
  colocación (`showPlacementHint`/`hidePlacementHint`) y preview de ducto/cable
  (`_updateDuctPreview`/`_removeDuctPreview`). El estado
  (`_estadoColocacion`: `modoActivo`, `pendingLine`, `postesIntermedios`,
  `rutaTrazo`, `contextMenuHandled`) vive en `ftth-mapa.js` y se inyecta en los
  módulos compartidos (`ftth-trazado.js` y `ftth-colocacion.js`).
- **`frontend/js/mapa/ftth-seleccion-elemento.js`**
  (`FTTHSeleccionMapa.crear(deps)`): resaltado centrado con compensación del
  panel real y pulso azul doble, modelo del popup de propiedades, apertura de
  diagramas, menú contextual y ejecución de acciones (`eliminar`, `mover`,
  `diagrama`, `properties`, reservas, extremos y OTDR). Las acciones concretas
  se inyectan desde `ftth-mapa.js`, que mantiene los wrappers públicos.
- Orden de carga en `index.html`: `ftth-categorias.js` → `ftth-capas.js` →
  `ftth-pulsos.js` → `ftth-otdr.js` → `ftth-trazado.js` →
  `ftth-seleccion-elemento.js` → `ftth-mapa.js`.

## Fase 2C — Propiedades y colocación extraídas (completada)

`ftth-mapa.js` bajó de ~2.830 a **~1.800 líneas** conservando `window.FTTHMapa`
y los IDs de capas/fuentes:

- **`frontend/js/mapa/ftth-propiedades.js`**
  (`FTTHPropiedadesMapa.crear(deps)`): editor modal de propiedades
  (`#element-properties-modal`), catálogo y render de etiquetas, pestañas con
  animación, historial, fotos, binder de chrome (copiar coordenadas, Google
  Maps, galería, crear etiqueta) y `guardarPropiedadesElemento`. Mantiene el
  fallback DOM existente cuando no hay isla React y delega a
  `ShadcnIslands.openElementProperties`, `FTTHFibraInspector` y
  `FTTHArmarioPropsModal` cuando corresponde.
- **`frontend/js/mapa/ftth-colocacion.js`**
  (`FTTHColocacionMapa.crear(deps)`): modo colocación/desactivación, modo
  mover, clics de mapa (incluido `handleMapClick`, doble clic, hover y menú
  contextual), `finishCableTraceAtPoint`, `colocarElemento`, `colocarDucto`,
  `agregarObjetoAlPoste`, `setModoSimple` y cancelación con Escape. Recibe
  `_estadoColocacion` para compartir el estado con el host y `ftth-trazado.js`.
- `ftth-mapa.js` conserva todos los wrappers de contrato (`showPropertiesModal`,
  `showPropertiesModalById`, `switchPropTab`, `guardarPropiedadesElemento`,
  `loadPropHistory`, `loadPropPhotos`, `activarModoColocacion`,
  `desactivarModoColocacion`, `setModoSimple`, `colocarElemento`,
  `colocarDucto`, `handleMap*`, etc.) y la orquestación de la capa.
- Orden de carga en `index.html`: `ftth-categorias.js` → `ftth-capas.js` →
  `ftth-pulsos.js` → `ftth-otdr.js` → `ftth-trazado.js` →
  `ftth-seleccion-elemento.js` → `ftth-propiedades.js` → `ftth-colocacion.js` →
  `ftth-mapa.js`.

## Fase 3 — Migración por contrato de legacy (Fase F) (completada)

- **`frontend/js/diagrama/ftth-fibra-geometria.js`** (`FTTHFibraGeometria`):
  helpers puros extraídos de `ftth-fibra-inspector.js` (Haversine,
  `normalizarTrazado`, `longitudTrazado`, `esTrazadoLineal`, `coordsDeTrazado`,
  `nombreObjeto`, `esPoste` y `resolverRecorridoFibra` con la reconciliación de
  `postes_intermedios`, `trazado_ruta` y `poste_ref_id`). Sin DOM ni red.
- **`frontend/js/diagrama/ftth-fibra-inspector.js`** consume
  `window.FTTHFibraGeometria` y conserva su contrato público
  (`FTTHFibraInspector.resolverRecorridoFibra`, `coordsDeTrazado`, etc.);
  se cargó `ftth-fibra-geometria.js` antes del inspector en `index.html`.
- **`FiberInspectorIsland.tsx`** usa `FTTHFibraGeometria` y ya no depende de
  `FTTHFibraInspector` (archivo legacy/DOM).
- **`frontend/js/host-legacy.js`** reducido de ~522 a ~275 líneas:
  - retirados restos muertos de modal de etiquetas/catálogo, colores,
    personalización placeholder, dashboard legacy, colapso de sidebar antigua,
    submenús y `escapeHtml` global;
  - conserva el panel técnico (`togglePanelObjetos`, `elegirObjetoPanel`,
    `toggleIlimitado`, `guardarObjetosDock` expuestos explícitamente en
    `window`) y el chrome del fallback DOM del modal de propiedades/resizers;
  - sidebar, personalización (colores/etiquetas) y dashboard quedan cubiertos
    por las islas React (`PersonalizacionIsland`, `DashboardIsland`, etc.).
- Motores congelados (`v25-nativo-engine.js`, `ftth-pop-papel.js`,
  `ftth-luz-global.js`) intactos; cualquier ajuste visual/estructural sigue
  haciéndose con overrides CSS acotados y documentados (como el z-index OTDR) o
  puentes de contrato.
- Verificado además con los E2E `verificar_host_sin_onclick.py` y
  `verificar_personalizacion.py`.

## Fase 4A — Consultas espaciales y paginación (completada)

- **`backend/app/domain/espacial.py`**:
  - `parse_bbox` valida `min_lon,min_lat,max_lon,max_lat` (400 si es inválido).
  - `elemento_intersecta_bbox` / `geometria_intersecta_bbox` implementan el
    fallback punto/línea (Liang-Barsky) para SQLite y pruebas puras.
  - `es_postgis` detecta PostgreSQL + extensión PostGIS; en ese caso
    `aplicar_filtro_bbox_postgis` usa `ST_Intersects(geom, ST_MakeEnvelope(...))`
    sobre el índice GiST de la migración `0021`.
- **`GET /api/elementos/todos`** añade `categoria` y `bbox` opcionales, orden
  estable por id, `total`/`hay_mas` y cabeceras `X-Total-Count`, `X-Limit` y
  `X-Offset`; conserva la respuesta GeoJSON y el contrato sin límite.
- Cabeceras de total/paginación añadidas en `auditoria`, `webhooks` (lista y
  `/entregas` con `offset`), `otdr/eventos` y `operaciones/ordenes`.
- **`backend/scripts/benchmark_mapa.py`**: prueba de carga ligera por GET
  (latencia media/p50/p95/p99, RPS, códigos) contra una API en marcha.
- Pruebas nuevas en `backend/tests/unit/test_espacial.py` y ampliaciones en
  `test_paginacion.py`/`test_webhooks.py`.

## Fase 4B — Teselas vectoriales y clustering (completada, opt-in)

- **`frontend/js/mapa/ftth-tiles.js`** (`FTTHTilesMapa.crear(deps)`):
  - Activa el modo teselas solo si `/api/config/flags` devuelve `tiles_url` y
    `tiles_enabled=true` (`TILES_ENABLED` / `TILES_URL` en backend).
  - Crea la fuente vectorial `ftth-tiles` (`<url>/ftth_elementos/{z}/{x}/{y}`)
    y las capas `ftth-tiles-ductos-layer`, `ftth-tiles-cables-layer` y
    `ftth-tiles-points-layer`.
  - Oculta las capas visuales GeoJSON mientras las teselas pintan el mapa; el
    flujo de edición sigue usando `ftth-elementos` y los endpoints actuales.
    Las interacciones sobre capas vectoriales hidratan la feature completa por
    `id` desde `_currentFeatures`; los filtros de carpetas también se aplican a
    las capas vectoriales.
  - Expone `activar`/`desactivar`/`refrescar`/`estado` para rollback y pruebas.
- **`frontend/js/mapa/ftth-clusters.js`** (`FTTHClustersMapa.crear(deps)`):
  - Clustering nativo de puntos (fuente `ftth-elementos-cluster`, radio 50,
    `clusterMaxZoom=14`) con capas `ftth-clusters-layer` y
    `ftth-clusters-count-layer`; click en cluster expande el zoom.
  - Opt-in con `clustering_enabled=true` (`CLUSTERING_ENABLED`), desactivado por
    defecto y excluyente con el modo teselas. Las capas individuales pasan a
    `minzoom=14` cuando se habilita.
- `/api/config/flags` expone `tiles_url`, `tiles_enabled` y
  `clustering_enabled`; `frontend/js/ftth-flags.js` publica el evento
  `ftth:flags` para activar/desactivar la escala en caliente.
- Pruebas en `backend/tests/unit/test_escala_mapa.py` y validación con sintaxis
  Node de los módulos nuevos.

### Validación real realizada (PostgreSQL 16.8 + PostGIS 3.7 + Martin 1.10.1)

- Entorno portable levantado fuera del repo con PostgreSQL 16.8 + PostGIS 3.7 y
  Martin 1.10.1 (`D:\tools\fibermap`), sobre base PostgreSQL nueva (sin tocar
  `backend/tachira_maps.db`).
- Migraciones Alembic hasta `0023_eventos_otdr`: corregido `0016_tenants.py`
  para insertar booleanos portables en PostgreSQL (`TRUE` vs `1`); la migración
  `0021_postgis_geom` creó `geom`, trigger `trg_ftth_elementos_geom` e índice
  GiST `ix_ftth_elementos_geom`.
- 3.002 elementos sintéticos (3.000 postes + caja + cable): `geom` poblado en
  3.002/3.002; `EXPLAIN (ANALYZE, BUFFERS)` confirma
  `Index Scan using ix_ftth_elementos_geom` para `ST_Intersects`.
- API real contra PostgreSQL: `/api/config/flags` con `tiles_enabled=true`,
  paginación `total=3002`, filtro `categoria=poste`, filtro `bbox` (5 nodos
  dentro de la caja) y cabeceras `X-Total-Count/X-Limit/X-Offset`.
- Martin respondió `/catalog` y tesela `ftth_elementos/14/{x}/{y}` con HTTP 200
  (`application/x-protobuf`), y el navegador cargó teselas de zoom 17 sin
  errores de consola; con teselas activas las capas GeoJSON quedaron
  `visibility:none` y las vectoriales visibles.
- Clustering en navegador: fuente con 3.001 puntos y 172 clusters renderizados
  al zoom 12; capas individuales con `minzoom=14` y sin errores.
- `backend/scripts/benchmark_mapa.py` contra PostgreSQL real: 80 peticiones,
  80 HTTP 200, 0 errores (concurrencia 8).
- Corregido en `ftth-tiles.js`/`ftth-clusters.js` el caso en que
  `map.isStyleLoaded()` es `false` mientras carga el estilo: las capas
  existentes se reutilizan y la visibilidad se reaplica.
- `backend/scripts/init_prod.py` ahora crea el esquema base
  (`Base.metadata.create_all`) antes de Alembic: funciona en una BD PostgreSQL
  totalmente vacía (prueba `test_init_prod.py`).
- Migración real desde una **copia temporal** de `backend/tachira_maps.db`
  (original intacto): `migrar_sqlite_a_postgres.py --omitir-huerfanos` copió
  **1.969 filas** (38 elementos, 135 tipos, 592 extremos, 144 puertos, 300
  fibras, etc.); se omitieron **8 filas huérfanas por FK** (2 operaciones, 1
  conexión, 5 empalmes) con aviso, porque SQLite no fuerza FKs.
  - `geom` en 38/38 elementos; proyecto `sasa` (5) con 18 elementos.
  - API real: paginación `total=18`, `categoria=poste` (12), `bbox` real
    devolvió ids `[112, 126, 127]`; tesela Martin 200 `application/x-protobuf`.
  - `EXPLAIN` con datos reales usa `Bitmap Index Scan on ix_ftth_elementos_geom`.
  - Benchmark real del proyecto 5: **60/60 peticiones 200**, 0 errores,
    ~78 req/s.

## Panel derecho de capas/carpetas (estilo Google Earth)

- **`frontend/src/islands/LayersIsland.tsx`**: la isla React reemplaza visualmente al
  árbol legacy (`#folders-panel` queda como proxy de estado para el rail y
  `FTTHSidebar`). El panel se ancla bajo el topbar y se pliega/despliega
  completo con el botón de cabecera (`layers-panel-collapse` /
  `layers-panel-expand`).
- **Carpetas**: desplegar/replegar (`folder-toggle`) funciona con el candado
  cerrado y el estado de cada carpeta se conserva al recargar. Se puede anidar
  una carpeta soltándola en el centro de otra, reordenar hermanas soltando en
  el borde superior/inferior, devolver a la raíz soltando en el área raíz.
- **Elementos**: traslado a carpetas y a "sin carpeta", inserción antes/después
  al soltar sobre otro elemento, selección múltiple con Ctrl/Mayús y
  reordenación dentro de la carpeta. Mover/reordenar no depende del candado
  (sólo se valida el rol de escritura); el candado protege crear/renombrar/
  eliminar.
- **Backend** (`backend/app/api/ftth_carpetas.py`):
  - `PUT /api/carpetas/reordenar` reordena/mueve carpetas en lote y rechaza
    ciclos; `PUT /api/carpetas/{id}` acepta `carpeta_padre_id: null` para
    devolver a la raíz (antes se ignoraba).
  - `PUT /api/carpetas/elementos/mover-lote` mueve elementos a una carpeta o
    los deja sin carpeta e inserta en la posición `indice`; el orden queda
    persistido en `ftth_carpeta_elementos.orden` (migración
    `0024_orden_carpetas`). `PUT /api/carpetas/{id}/elementos/orden` mantiene
    el contrato de orden explícito.
- **Filtro**: el icono de filtro muestra los 12 tipos del catálogo real
  "Tipos de objetos" (`FTTHTipos.getCategorias()`), no sólo las categorías
  presentes en el proyecto; acepta alias de categoría (`post`, `caja`, etc.).
- **Pruebas**: `backend/tests/unit/test_carpetas_panel.py` (API de orden,
  movimiento a raíz, ciclos, inserción y contrato de la isla) y
  `backend/tests/e2e/herramientas/verificar_panel_capas.py` (plegado sin
  candado, catálogo completo en filtro y botón de panel completo).

## Rail izquierdo: Tipos, Herramientas de red y Agregar objetos en React

- **Motor único del rail:** `LeftRailIsland`, `HerramientasRedIsland` y
  `ObjectDockIsland` se montan dentro de `#sidebar-navy` y usan las mismas
  clases/estado que el resto de accesos: `.oz-rail-item`, `.oz-rail-trigger`,
  `.oz-simple-tooltip` y `.oz-flyout-panel`, controlados por
  `frontend/js/ui-sidebar.js`. Los flyouts se abren a la derecha de la barra
  (sin recortarse por el ancho de 38 px) y respetan hover-intent, clic, Escape
  y cierre al elegir una opción.
- **Textos completos y sin estética de dock flotante:** se retiraron borde negro
  duro, sombra `5px 5px 0` y filas horizontales de los antiguos
  `ObjectDockIsland`/`HerramientasRedIsland`; las opciones muestran “Medir
  distancia”, “Informe de área”, el catálogo completo de objetos y los botones
  “Modo ilimitado” / “Guardar objetos” con el sistema visual OZMap.
- **Sin HTML legacy del dock:** se eliminó `#techDock/#techPanel/#objectGroup`
  de `frontend/index.html` y sus estilos; el “+” y las herramientas viven en el
  rail. `host-legacy.js` conserva los contratos globales (`togglePanelObjetos`,
  `elegirObjetoPanel`, `toggleIlimitado`, `guardarObjetosDock`) sin depender del
  DOM retirado.
- **Eventos de estado:** `ftth:objeto-seleccionado` (mapa/colocación),
  `ftth:modo-ilimitado` y `ftth-pendientes` mantienen sincronizados los iconos
  activos, la categoría seleccionada y el contador de pendientes; el rol
  `lectura` mantiene visible Herramientas de red y oculta `#object-dock-mount`.
- **Pruebas:** `test_herramientas_red_ui.py`, `test_host_sin_onclick.py`,
  `test_permisos_ui.py` y el E2E `verificar_rail_izquierda.py` (tamaño 32x32,
  ausencia de `#techDock`, flyouts sin recortes, estados activos y delegación).

## Ventanas flotantes de herramientas y resumen de colocación

- **`ToolPopup` compartido:** `frontend/src/components/ui/tool-popup.tsx` reutiliza
  `ShellHeader` y la jerarquía visual fija abajo-derecha de la linterna/OTDR
  (`z-[560000]`, cabecera navy, cuerpo blanco, botón cerrar estándar). Se
  renderiza por portal React al `#shadcn-portal-root`; no usa `innerHTML`.
- **Medición de distancia:** al activar la herramienta aparece la ventana
  `medicion-window` con longitud acumulada, número de vértices e instrucciones.
  Se actualiza en vivo; Enter/doble clic finaliza y conserva el resultado;
  el cierre (X o botón) limpia el trazado. Mientras está activa, `Esc` retrocede
  el último punto; cuando no quedan puntos, cierra la herramienta.
- **Informe de área:** durante el trazado se muestra `zona-dibujo-window`; al
  cerrar el polígono ya no se abre el informe automáticamente, sino la ventana
  técnica `informe-zona-window` con superficie estimada, vértices, WGS84,
  método geodésico y el botón **Ver informe de zona** (además de Cerrar).
  `Esc` retrocede el último vértice y, sin vértices, cierra la delimitación.
  Al abrir/cerrar el informe, la ventana de zona se oculta/reaparece.
- **Motor de dibujo:** `map-draw.ts` añade `deshacer()` a `ControlHerramienta` y
  los callbacks de finalización informan la cantidad de puntos/vértices.
- **Resumen de colocación de objetos:** `ftth-colocacion.js` agrupa el lote
  colocado (`loteColocado`), emite `ftth:colocacion-resumen` en modo uno a uno,
  ilimitado (en vivo con `Finalizar colocación`) y al soltar el modo con `Esc`;
  `ObjectDockIsland` lo muestra en `colocacion-window` con cantidad, detalle,
  **Guardar**, **Cancelar** y cerrar (conservando el borrador). Cancelar llama a
  `FTTHMapa.descartarPendientes(tempIds)`, que retira los provisionales del mapa,
  la cola y el borrador local; Guardar usa el flujo existente de
  `guardarObjetosDock`.
- **Pruebas:** `backend/tests/unit/test_herramientas_red_ui.py` y el E2E
  `backend/tests/e2e/herramientas/verificar_popups_herramientas.py`.

## Anclaje bidireccional cable ↔ cajas/mangas

- **Regla geométrica:** una caja/manga está anclada a un cable cuando es su
  extremo lógico A/B, cuando cuelga de un poste/nodo de la ruta
  (`poste_ref_id` dentro de `postes_intermedios` / `trazado_ruta` / geometría) o
  cuando estaba sobre la línea anterior. En cualquiera de los casos su posición
  debe quedar siempre sobre la línea del cable.
- **Mover un poste/armario:** además de recalcular los cables que pasan por él
  (`recalcular_cables_del_poste`), las cajas/mangas montadas en ese poste lo
  acompañan y los cables anclados a ellas se actualizan aunque su trazado use un
  punto libre. Tras cada recálculo las cajas/mangas ancladas se proyectan sobre
  la geometría nueva (`sincronizar_puntos_anclados_al_cable`).
- **Mover una caja/manga (clic derecho → Mover Objeto):**
  `actualizar_cables_por_punto_movido` arrastra la punta o el vértice del cable
  hacia la nueva posición; `trazado_ruta` pasa a apuntar al elemento vivo
  (`{"elemento": id}`) para que futuros movimientos sigan a la caja/manga y no
  reviertan su posición.
- **Editar la geometría de un cable:** si se mueve un vértice o se envía
  `coords_json`, las cajas/mangas ancladas se recolocan sobre la línea nueva (y
  lo que estaba en el vértice movido sigue a ese vértice).
- **Respuesta del PUT `/api/elementos/{id}`:** conserva `cables_recalculados`
  (con `coords` para repintar de inmediato) y añade `elementos_recalculados`
  (`elemento_id`, `categoria`, `lat`, `lon`) para que
  `frontend/js/mapa/ftth-colocacion.js` parchee en el mapa las cajas/mangas
  reubicadas sin esperar al refresco completo.
- **Pruebas:** `backend/tests/unit/test_anclaje_caja_cable.py` y el E2E
  `backend/tests/e2e/herramientas/verificar_anclaje_caja_cable.py` (en
  `run_e2e_smoke.py`).

## Barra superior mínima, buscador de coordenadas y módulos React

- **Topbar:** se retiraron los botones legacy `Exportar red`, `Importar capa`,
  `Importar a red` y `Quitar capa` (y el input de archivo). La barra superior
  solo conserva el selector de proyecto, el buscador de coordenadas y el usuario.
- **Buscador de coordenadas:** `frontend/src/islands/CoordinateSearchIsland.tsx` es una
  isla React/shadcn que parsea `lat, lon` (también admite `lon, lat` cuando el
  primer valor excede 90°), valida rango, centra el mapa con `flyTo`, deja un
  marcador temporal y muestra error/confirmación. La lógica pura vive en
  `frontend/src/lib/map/coordinates.ts`.
- **Vista del mapa:** `frontend/src/islands/MapBasemapIsland.tsx` es la única
  herramienta flotante junto a Capas (Calles/Satélite/Terreno/Híbrido). Se
  eliminaron los botones manuales `- Zoom` y `Mi ubicación`, el menú basemap por
  `innerHTML` y las funciones de importar/exportar/geolocalizar de `app.js`;
  `app.js` queda como inicializador MapLibre y expone `window.FTTHBasemap`.
  El selector se reubica con `html.layers-panel-open` (282 px a la izquierda del
  panel desplegado de 270 px; 92 px con Capas plegado) para no superponerse con
  el panel ni con la pestaña “Capas” y seguir siendo cambiable en ambos estados.
- **Rail izquierdo 100% React:** `LeftRailIsland` renderiza accesos directos,
  Tipos, Personalización y Capas; `HerramientasRedIsland` y `ObjectDockIsland`
  siguen siendo islas React. `index.html` solo tiene puntos de montaje.
  `Herramientas de red` incorpora “Importar a red” para conservar el acceso a
  `ImportarRedIsland` sin botón en la topbar.
- **Panel derecho 100% React:** `LayersIsland` asume la carga de carpetas y
  elementos, la aplicación de filtros al mapa y el contrato `FTTHLayersIsland`;
  `ftth-carpetas.js` fue eliminado (el puente `FTTHCarpetas` vive inline en
  `islands-entry.tsx`) y `#folders-panel` es un marcador vacío de compatibilidad.
- **Limpieza de código muerto (fase 2):** se eliminaron `ftth-carpetas.js`,
  `ui-acciones.js`, `ftth-tipos.js` (datos puros migrados a `frontend/src/lib/catalogo/tipos.ts`),
  `host-legacy.js`, `ftth-propiedades.js` + `#element-properties-modal`,
  `ftth-hilos.js`, `ftth-fibra-inspector.js`, `ftth-splitter-inspector.js`,
  `ui-sidebar.js` (movido a `frontend/src/lib/rail/railController.ts`), `ui/index.html`,
  `main.tsx`, `App.tsx`, `AppContext`, `Topbar.tsx`, `Sidebar.tsx`, `MapView.tsx`,
  `InsideBoxModal`, modales/paneles demo y `card`/`tooltip` sin uso. Las islas
  consumen `showToast` desde `frontend/src/lib/ui/toast.ts` y el puente `FTTHTipos`
  quedó inline en `islands-entry.tsx`.
- **Pruebas:** `backend/tests/unit/test_map_style.py`,
  `test_sidebar_navegacion.py`, `test_carpetas_panel.py`,
  `test_arquitectura_sin_puente_catalogo.py` y el E2E
  `backend/tests/e2e/herramientas/verificar_topbar_busqueda_capas.py`.

## Catálogo, colores y plantillas visuales sin globals

- **`frontend/src/lib/catalogo/colores.ts`:** paleta TIA-598-C tipada, única fuente para
  plantillas visuales e informe (`dataset.ts` la importa; ya no hay copia duplicada).
- **`frontend/src/lib/catalogo/reglasCable.ts`:** reglas puras `con_buffer`/`drop`
  tipadas; se eliminó `ftth-cable-reglas.js` (sin consumidores de runtime).
- **`frontend/src/lib/catalogo/plantillas.ts` + `plantillas/{fibra,splitter}.ts`:**
  registro y plantillas visuales migrados a módulos TS; usan `showToast` interno y
  ya no se auto-registran por `window.FTTHPlantillas` ni exponen
  `window.FTTHPlantillaFibra`/`Splitter`.
- **Diagrama:** el diagrama y el resto de motores legacy se empaquetan en el
  bundle único `/ui-islands/islands.js` generado por `frontend/vite-legacy-plugin.ts`
  (ya no existe `diagrama-entry.ts` ni `/ui-islands/diagrama.js`); se retiraron
  todos los `<script>` clásicos de `frontend/index.html` y los archivos legacy de
  colores/reglas/plantillas.
- **Sin puente global:** no existe ningún `window.FTTH*`, `window.ShadcnIslands`,
  `window.map` ni `window.currentProjectId` en el window real. Los motores legacy
  reciben un facade interno y las islas consumen `appController`, `currentProject`,
  `authSession` y los adaptadores de `lib/legacy/**`. Los tests
  `test_arquitectura_sin_puente_catalogo.py` y
  `test_arquitectura_sin_puente_global.py` impiden que reaparezcan. La sesión
  (`auth-client.js`) se migró a `frontend/src/lib/auth/session.ts`.

### Pendiente de infraestructura / mejoras futuras

- Repetir `EXPLAIN ANALYZE` y benchmark con datos reales de producción
  (miles/decenas de miles de elementos, PostgreSQL dedicado) y ajustar
  simplificación/viewport loading.
- Si se requieren decenas de pulsos simultáneos, evaluar pasar el motor de
  pulsos de GeoJSON por frame a propiedades GPU dedicadas; hoy ya está acotado
  a 24.
- Pruebas de carga y observabilidad según `docs/arquitectura/ESCALABILIDAD_Y_ROBUSTEZ.md`.

## Comandos de verificación

```powershell
python -m pytest backend/tests
cd frontend; npm.cmd run build; npm.cmd run lint
python backend/scripts/run_e2e_smoke.py
```
