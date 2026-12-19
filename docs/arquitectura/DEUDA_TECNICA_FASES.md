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

## Fase 2 — Extraer el resto de `ftth-mapa.js` (próxima)

Objetivo: reducirlo a un orquestador delgado sin cambiar `window.FTTHMapa`.

- `frontend/js/mapa/ftth-capas.js`: definición de capas, filtros, etiquetas y
  aplicación de estilos (recibe `map`, `source`, features y categorías).
- `frontend/js/mapa/ftth-trazado.js`: modo colocación, `_pendingLine`,
  `_postesIntermedios`, `_rutaTrazo`, preview de ducto/cable y selección de
  postes.
- `frontend/js/mapa/ftth-seleccion-elemento.js`: popup, context menu, mover,
  propiedades y resaltado.
- `frontend/js/mapa/ftth-otdr.js`: cálculo topológico OTDR, capas de falla,
  pulso rojo y payload de incidencia.
- Criterio: mantener IDs de capas/fuentes y métodos globales; cada extracción en
  commit/PR separado con E2E de regresión.

## Fase 3 — Migración por contrato de legacy (Fase F)

- Separar helpers puros de `ftth-fibra-inspector.js` (por ejemplo
  `resolverRecorridoFibra`/`coordsDeTrazado`) a un módulo compartido y dejar la
  isla React sin depender del archivo legacy.
- Retirar restos muertos de `host-legacy.js` por módulos pequeños (etiquetas,
  colores, dashboard legacy) verificando que las islas cubren el 100% de la ruta.
- Motores congelados (`v25-nativo-engine.js`, `ftth-pop-papel.js`,
  `ftth-luz-global.js`): no se reescriben; cualquier ajuste visual/estructural
  se hace con overrides CSS acotados y documentados (como el z-index OTDR) o
  puentes de contrato.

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
