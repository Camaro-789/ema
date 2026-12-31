# Arquitectura final — MapOLT / FiberMap FTTH

> **Fecha:** 2026-12-26
> **Alcance:** estado actual del frontend, motores, backend y reglas de extensión.

## 1. Punto de entrada

`frontend/index.html` es el único shell de la aplicación. Sirve:

- el mapa MapLibre (`#map`);
- la barra lateral y el panel técnico de objetos;
- la ventana de Tipos, el Dashboard y el toast;
- los includes de CSS/JS y las islas React.

No tiene código JavaScript inline ni atributos `onclick`. Carga un único bundle
módulo (`/ui-islands/islands.js`) más MapLibre; el antiguo delegado
`ui-acciones.js` fue retirado.

## 2. Capas del frontend

### 2.1 Motores TypeScript y facade interno

La migración de `frontend/js/**` a TypeScript está **100% completada**:
`frontend/js/` tiene **0 archivos** y `frontend/vite-legacy-plugin.ts` fue eliminado.
Todos los motores se compilan dentro de `/ui-islands/islands.js` con un facade
interno (`frontend/src/lib/legacy/windowFacade.ts`). El `window` real no expone
`FTTH*`, `ShadcnIslands`, `map` ni `currentProjectId`.

Todos los motores y servicios viven en TypeScript bajo `frontend/src/lib/`:
- `frontend/src/lib/app/` — inicialización MapLibre y mapas base (`basemap.ts`), `flags.ts`, `pwa.ts`.
- `frontend/src/lib/map/` — mapa completo, iconos SDF/SVG (`iconos.ts`), capas, pulsos, tiles, clusters, trazado, selección, OTDR y colocación.
- `frontend/src/lib/diagrama/` — geometría de fibra, fusiones y diagrama lógico (con tests unitarios TS).
- `frontend/src/lib/popPapel/` — cajas NAP, mangas, empalmes y panel derecho V7 (con tests unitarios TS).
- `frontend/src/lib/trazabilidad/` — trazabilidad global y linterna (`luzGlobal.ts`, `luzGlobalPure.ts` + tests).
- `frontend/src/lib/pop/` — shell nativo de armario (`v25Nativo.ts`, `v25BodyTree.ts`, `entrada.ts`, `enginePure.ts`, `engineDom.ts`, `engineOtdr.ts`, `engineRouting.ts`, `engineModals.ts`, `enginePulse.ts`, `engineTags.ts`) y el motor POP v25 completo bajo `frontend/src/lib/pop/engine/**` (`initEngine.ts`, `rackView.ts`, `dynView.ts`, `matrixView.ts`, `torchTrace.ts`, `traceSession.ts`, `opticalModel.ts`, `equipModals.ts`, `cabCableModals.ts`, `pulseComm.ts`, `mapOltAdapter.ts`, `mapOltLightSync.ts`, `armarioState.ts`, `uiCleanup.ts`).

### 2.2 Islas React + shadcn/ui (destino)

- Un único árbol React: `frontend/src/app/AppShell.tsx`, montado desde
  `frontend/src/islands-entry.tsx` con portales a los puntos de montaje.
- Estado y servicios compartidos: `frontend/src/lib/app/appController.ts`,
  `lib/auth/session.ts`, `lib/project/currentProject.ts`,
  `lib/events/appEvents.ts`, `lib/map/mapService.ts`, `lib/layers/layersBridge.ts`
  y `lib/rail/railController.ts`.
- Build a `/ui-islands/islands.js` + `islands.css` con vendors separados en
  `chunks/` (React, Radix, iconos) para cachear y reducir el entry.
- CSS aislado bajo `.shadcn-island`; estilos globales solo para el host.
- Los motores legacy consumen contratos internos tipados
  (`frontend/src/lib/legacy/contracts.ts` + `adapters.ts`), nunca globals del navegador.
- Toda UI nueva o modernizada vive en `frontend/src/islands/` o `frontend/src/components/ui/`,
  sin `innerHTML`, sin `onclick` inline y sin diálogos nativos; para confirmar o
  pedir texto usa `useDialogs()` (`components/ui/confirm-dialog.tsx`).
- Emergentes: usar los shells compartidos (`WindowShell`, `PanelShell`,
  `ModalShell`, `PopupShell` + `ShellHeader`) y los controles shadcn/ui. Guía y
  muestra en [`MOTOR_ESTILO_EMERGENTES.md`](./MOTOR_ESTILO_EMERGENTES.md).

### 2.3 Motores congelados

**Política de migración (decidida):** no se reescriben de golpe. La migración es
strangler por pantallas: primero caja/manga/splitter, luego armario (rack, panel
dinámico, tooltips `WeakMap`, linterna/trazas, matriz y modales) una vista a la
vez. Cada pantalla debe tener paridad, pruebas unitarias y E2E antes de retirar
su código legacy. El borde legacy `crearFragmentoLegacy` (`DOMParser`) ya fue
retirado de `frontend/js/app.js` y la guardia
`test_crear_fragmento_legacy_solo_puede_decrecer` mantiene **0 usos permitidos**.

**Estado de la migración:**
- `frontend/js/` bajó de **22 archivos legacy → 0 archivos** (migración 100% completada; `v25-nativo-engine.js` y `frontend/vite-legacy-plugin.ts` fueron eliminados).
- El motor de armario POP v25 vive íntegramente en TypeScript bajo `frontend/src/lib/pop/engine/**` (100% DOM directo, 0 usos de `crearFragmentoLegacy`, 0 plantillas HTML, 0 globals `window.*` y 0 `any`), apoyado en `frontend/src/lib/pop/{enginePure,engineDom,engineOtdr,engineRouting,engineModals,enginePulse,engineTags}.ts`.
- `ftth-pop-papel.js`, `ftth-diagrama.js`, `ftth-fusiones.js`, `ftth-fibra-geometria.js`, `ftth-luz-global.js`, `v25-nativo.js`, `v25-nativo-engine.js`, `entrada.js`, `app.js`, `ftth-flags.js`, `ftth-iconos.js`, `pwa.js` y todo `frontend/js/mapa/` fueron migrados a TypeScript y eliminados.

### 2.4 Diagramas e inspectores

Viven en `frontend/src/lib/diagrama/` y `frontend/src/lib/popPapel/` (con tests unitarios nativos en Node 24: `npm.cmd --prefix frontend run test`). Consumen el estado del servidor y no duplican reglas ópticas.

## 3. Backend (autoridad)

- `backend/app/main.py` monta FastAPI y los routers.
- `backend/app/api/` expone el contrato HTTP (**111 rutas OpenAPI**), modularizado con fachadas retrocompatibles:
  - `ftth_logica.py` → `ftth_logica_mod/` (`comunes`, `cables_hilos`, `dispositivos_nodo` → `bandejas_dispositivos`/`nodo_dto`/`mutaciones_nodo`, `division_cables`, `empalmes_trazas`).
  - `clientes.py` → `clientes_mod/` (`schemas_helpers`, `ctos_puertos`, `clientes_crud`, `contratos_onts`).
  - `reportes.py` → `reportes_mod/` (`metricas`, `exportacion`, `programados`).
  - `ftth_tipos.py` normaliza tipos: ODF (`bandejas × puertos_bandeja`), cable (`normalizar_cable`), splitter (`división` y clase), OLT (`puertos_pon` modular).
- `backend/app/domain/reglas.py`, `trazabilidad_optica.py` (fachada → `trazabilidad_optica_mod/{calculos,diagrama_traza,continuidad_luz}.py`) y `servicios.py` (fachada → `servicios_mod/{base,equipos_cables,conexiones_contexto}.py`) son la fuente única de reglas, pérdidas y presupuesto óptico.
- `backend/app/models/ftth_logica.py` (fachada → `ftth_logica_mod/{normalizacion,tablas,secuencias,geometria_reactiva,elementos_crud}.py`) define límites y tablas ORM.
- Ningún archivo Python de `backend/app/` supera las 900 líneas.
- `backend/app/tenant.py` aplica el aislamiento multiempresa.
- Los catálogos `ftth_etiquetas` y `ftth_colores` tienen `tenant_id` directo y
  filtran por tenant en la API; el catálogo base (tenant 1 / proyecto 1) se
  comparte en solo lectura.
- La tabla `tenants` y `/api/tenants` (solo admin de la empresa base) permiten
  crear/activar/renombrar empresas; se gestionan desde Usuarios y roles.
- `api_keys` permite autenticar integraciones con `X-API-Key` por empresa y rol;
  el texto se muestra una sola vez (solo se guarda el hash).
- `webhooks` + `webhook_eventos` implementan notificaciones salientes con outbox
  y firma HMAC; el envío corre por cron (`scripts/procesar_webhooks.py`).
- Las tablas hijas del motor (`tipos`, `carpetas`, `bandejas`, `dispositivos`,
  `puertos`, cables/fibras, empalmes, diagrama y secuencias) guardan `tenant_id`.
  `app/tenant_auto.py` lo hereda del proyecto en cada alta, sin repetir lógica.
- `backend/app/auth.py` aplica autenticación y permisos: lectura para cualquier
  usuario autenticado; escritura solo `admin`, `ingeniero`, `supervisor` o
  `tecnico` (`usuario_o_escritura`, aplicado en `main.py`). El frontend refleja
  el rol con `authSession.canWrite()`, `data-rol` y el aviso “Solo lectura”.
- `ContextoMiddleware` añade `X-Request-ID` y logs; los errores incluyen
  `request_id`; `/api/ready` verifica la base de datos. Añade cabeceras de
  seguridad (`nosniff`, `SAMEORIGIN`, `Referrer-Policy`, HSTS en HTTPS).
- La migración `0020` crea índices compuestos por tenant/proyecto/estado.

Regla: si una validación existe en el backend, el frontend **no** la reimplementa;
solo la refleja para comodidad (p. ej. sugerir atenuación).

## 4. Flujos clave

### Mapa
`frontend/src/lib/app/basemap.ts` inicializa MapLibre → `FTTHMapa.init()` (`frontend/src/lib/map/mapa.ts`) → clics del rail (`LeftRailIsland`) → `FTTHMapa.seleccionarObjeto()` → picker del catálogo.

### Catálogo de tipos
Rail React (`LeftRailIsland` / `appController.openTipos()`) → isla
`TiposCatalogIsland` → presets de `frontend/src/lib/catalogo/tipos.ts` → guardado en
`/api/tipos/` → normalización en backend → `appEvents.emit("ftth:tipos-updated")`.

### Armario
`app.pop.abrir(id, {categoria:'armario'})` → `frontend/src/lib/pop/entrada.ts` → `v25Nativo.ts` → `frontend/src/lib/pop/engine/initEngine.ts` + módulos (`rackView`, `dynView`, `matrixView`, `torchTrace`, `traceSession`, `opticalModel`, `equipModals`, `cabCableModals`, `pulseComm`, `mapOltAdapter`, `mapOltLightSync`) → panel dinámico / matriz.

### Caja / manga / cable
`frontend/src/lib/popPapel/` + `frontend/src/lib/diagrama/`; sin reglas duplicadas.

## 5. Despliegue

El despliegue de producción está documentado en
[`DESPLIEGUE.md`](./DESPLIEGUE.md): Docker Compose con PostGIS, Redis, API con
Gunicorn, workers dedicados de webhooks/reportes, Caddy con TLS y volúmenes
persistentes para Postgres y evidencias.

## 6. Convenciones de extensión
1. Auditar referencias antes de editar (`grep`/`Select-String` en `backend/`,
   `frontend/` y `ui/`).
2. UI nueva: isla React en `frontend/src/islands/` con shadcn/ui.
3. Comportamiento de host: servicios TS en `frontend/src/lib/` y eventos tipados (`appEvents`); nunca `onclick` ni `innerHTML`.
4. Reglas de red: backend; el frontend solo presenta/sugiere.
5. Motores TS: cambio mínimo + tests unitarios (`npm.cmd --prefix frontend run test`) y `smoke_motores.py`.
6. Pruebas contra BD sintética; nunca `backend/tachira_maps.db`.

## 7. Gate de entrega

```powershell
python backend/scripts/gate.py
```

Equivalente paso a paso:

```powershell
cd frontend; npm.cmd run build; npm.cmd run lint; npm.cmd run test
python -m pytest backend/tests -q
python backend/scripts/run_e2e_smoke.py
```

## 8. Deuda pendiente (endurecimiento)

- Bajar progresivamente el trinquete de deuda histórica `any` / `as unknown as` en `frontend/src/` (actualmente congelado en 270 ocurrencias en `test_sin_basura_arquitectura.py`; 0 permitidas en código nuevo).
- Trocear por dominio cohesivo los 5 archivos TS grandes (`diagrama.ts`, `popPapel.ts`, `engine/initEngine.ts`, `mapa.ts`, `engine/dynView.ts`).
- Ampliar cobertura de tests unitarios TS en módulos de lógica pura.
- Fase D real: adaptadores de fabricante (requiere equipo/credenciales).
- Fase C: granularidad fina de permisos por rol.
