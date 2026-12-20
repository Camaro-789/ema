# Deuda técnica: plan de fases

> **Fecha:** 2026-12-19
> **Objetivo:** reducir deuda técnica sin romper contratos ni motores congelados.
> Cada fase se entrega con pruebas y build en verde.

## Estado de migraciones pendientes (aclaración)

- **Base de datos (Alembic):** al día en `0023_eventos_otdr`. No hay migración
  pendiente en el código; `app.main` aplica `upgrade head` al arrancar.
- **Migración Strangler Fig del host legacy a islas/tokens (Fase F):** pendiente
  en documentación (`host-legacy.js`, helpers legacy de `ftth-fibra-inspector.js`,
  etc.). Se aborda por contrato y sin reescribir los motores congelados.
- **PostgreSQL/PostGIS (Fase E):** pendiente y bloqueada por infraestructura
  (requiere instancia PostgreSQL/PostGIS); el kit y la guía ya existen en
  `docs/arquitectura/postgis/README.md`.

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

## Fase 4 — Rendimiento y escala

- PostGIS/PostgreSQL + índices espaciales y paginación de listados grandes.
- Tiles vectoriales/clustering para mapas con miles de elementos.
- Si se requieren decenas de pulsos simultáneos, evaluar pasar el motor de
  pulsos de GeoJSON por frame a propiedades GPU dedicadas; hoy ya está acotado
  a 24.
- Pruebas de carga y observabilidad según `docs/arquitectura/ESCALABILIDAD_Y_ROBUSTEZ.md`.

## Comandos de verificación

```powershell
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
cd ui; npm.cmd run build; npm.cmd run lint
python backend/scripts/run_e2e_smoke.py
```
