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

### 2.1 Motores legacy empaquetados (adaptadores internos)

Los motores de `frontend/js/**` ya no se cargan como `<script>` clásicos. El
plugin `ui/vite-legacy-plugin.ts` los concatena dentro de `/ui-islands/islands.js`
y los ejecuta con un facade interno de `window` (`ui/src/lib/legacy/windowFacade.ts`).
El `window` real no expone `FTTH*`, `ShadcnIslands`, `map` ni `currentProjectId`.

| Archivo | Responsabilidad |
|---|---|
| `frontend/js/pop/v25-nativo-engine.js` | Único motor legacy restante (100% DOM directo, 0 `window.*`, conectado a `ui/src/lib/pop/{enginePure,engineDom,engineOtdr}.ts`). |

Todo lo demás ya vive en TypeScript estricto bajo `ui/src/lib/`:
- `ui/src/lib/app/` — inicialización MapLibre y mapas base (`basemap.ts`), `flags.ts`, `pwa.ts`.
- `ui/src/lib/map/` — mapa completo, iconos SDF/SVG (`iconos.ts`), capas, pulsos, tiles, clusters, trazado, selección, OTDR y colocación.
- `ui/src/lib/diagrama/` — geometría de fibra, fusiones y diagrama lógico (con tests unitarios TS).
- `ui/src/lib/popPapel/` — cajas NAP, mangas, empalmes y panel derecho V7 (con tests unitarios TS).
- `ui/src/lib/trazabilidad/` — trazabilidad global y linterna (`luzGlobal.ts`, `luzGlobalPure.ts` + tests).
- `ui/src/lib/pop/` — shell nativo de armario (`v25Nativo.ts`, `v25BodyTree.ts`, `entrada.ts`, `enginePure.ts`, `engineDom.ts`, `engineOtdr.ts`).

### 2.2 Islas React + shadcn/ui (destino)

- Un único árbol React: `ui/src/app/AppShell.tsx`, montado desde
  `ui/src/islands-entry.tsx` con portales a los puntos de montaje.
- Estado y servicios compartidos: `ui/src/lib/app/appController.ts`,
  `lib/auth/session.ts`, `lib/project/currentProject.ts`,
  `lib/events/appEvents.ts`, `lib/map/mapService.ts`, `lib/layers/layersBridge.ts`
  y `lib/rail/railController.ts`.
- Build a `/ui-islands/islands.js` + `islands.css` con vendors separados en
  `chunks/` (React, Radix, iconos) para cachear y reducir el entry.
- CSS aislado bajo `.shadcn-island`; estilos globales solo para el host.
- Los motores legacy consumen contratos internos tipados
  (`ui/src/lib/legacy/contracts.ts` + `adapters.ts`), nunca globals del navegador.
- Toda UI nueva o modernizada vive en `ui/src/islands/` o `ui/src/components/ui/`,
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
- `frontend/js/` bajó de **22 archivos legacy → 1 solo archivo** (`frontend/js/pop/v25-nativo-engine.js`).
- `v25-nativo-engine.js` ya está en DOM directo (0 usos de `crearFragmentoLegacy`, 0 plantillas HTML, 0 globals `window.*`) y consume `ui/src/lib/pop/{enginePure,engineDom,engineOtdr}.ts` como fuente única de constantes ópticas, helpers DOM/SVG, `makeModalsDraggable` y diálogo OTDR (`triggerOtdrArmario`).
- `ftth-pop-papel.js`, `ftth-diagrama.js`, `ftth-fusiones.js`, `ftth-fibra-geometria.js`, `ftth-luz-global.js`, `v25-nativo.js`, `entrada.js`, `app.js`, `ftth-flags.js`, `ftth-iconos.js`, `pwa.js` y todo `frontend/js/mapa/` fueron migrados a TypeScript y eliminados.

### 2.4 Diagramas e inspectores

Viven en `ui/src/lib/diagrama/` y `ui/src/lib/popPapel/` (con tests unitarios nativos en Node 24: `npm.cmd --prefix ui run test`). Consumen el estado del servidor y no duplican reglas ópticas.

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
`ui/src/lib/app/basemap.ts` inicializa MapLibre → `FTTHMapa.init()` (`ui/src/lib/map/mapa.ts`) → clics del rail (`LeftRailIsland`) → `FTTHMapa.seleccionarObjeto()` → picker del catálogo.

### Catálogo de tipos
Rail React (`LeftRailIsland` / `appController.openTipos()`) → isla
`TiposCatalogIsland` → presets de `ui/src/lib/catalogo/tipos.ts` → guardado en
`/api/tipos/` → normalización en backend → `appEvents.emit("ftth:tipos-updated")`.

### Armario
`app.pop.abrir(id, {categoria:'armario'})` → `ui/src/lib/pop/entrada.ts` → `v25Nativo.ts` → motor nativo (`v25-nativo-engine.js`, apoyado en `enginePure.ts`, `engineDom.ts`, `engineOtdr.ts`) → panel dinámico / matriz.

### Caja / manga / cable
`ui/src/lib/popPapel/` + `ui/src/lib/diagrama/`; sin reglas duplicadas.

## 5. Despliegue

El despliegue de producción está documentado en
[`DESPLIEGUE.md`](./DESPLIEGUE.md): Docker Compose con PostGIS, Redis, API con
Gunicorn, workers dedicados de webhooks/reportes, Caddy con TLS y volúmenes
persistentes para Postgres y evidencias.

## 6. Convenciones de extensión
1. Auditar referencias antes de editar (`grep`/`Select-String` en `backend/`,
   `frontend/` y `ui/`).
2. UI nueva: isla React en `ui/src/islands/` con shadcn/ui.
3. Comportamiento de host: `data-action` + `ui-acciones.js`; nunca `onclick`.
4. Reglas de red: backend; el frontend solo presenta/sugiere.
5. Motores congelados: cambio mínimo + `smoke_motores.py`.
6. Pruebas contra BD sintética; nunca `backend/tachira_maps.db`.

## 6. Gate de entrega

```powershell
python -m pytest backend/tests
cd ui; npm.cmd run build
python backend/tests/e2e/herramientas/smoke_motores.py --url http://127.0.0.1:<puerto>/
python backend/tests/e2e/herramientas/verificar_presets_olt_odf.py --url ...
python backend/tests/e2e/herramientas/verificar_odf_bandejas.py --url ...
python backend/tests/e2e/herramientas/verificar_host_sin_onclick.py --url ...
```


## 7. Deuda pendiente

- Retirar CSS/JS intra-archivo sin uso (la auditoría actual no encontró archivos
  huérfanos ni funciones muertas fuera de `toggleSubmenuTipos`, ya eliminada).
- Fase E: PostgreSQL/PostGIS, API pública, webhooks y backups.
- Fase D real: adaptadores de fabricante (requiere equipo/credenciales).
- Fase C: granularidad fina de permisos por rol.
