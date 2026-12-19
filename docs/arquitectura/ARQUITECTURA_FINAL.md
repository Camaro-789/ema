# Arquitectura final — MapOLT / FiberMap FTTH

> **Fecha:** 2026-12-11
> **Alcance:** estado actual del frontend, motores, backend y reglas de extensión.

## 1. Punto de entrada

`frontend/index.html` es el único shell de la aplicación. Sirve:

- el mapa MapLibre (`#map`);
- la barra lateral y el panel técnico de objetos;
- la ventana de Tipos, el Dashboard y el toast;
- los includes de CSS/JS y las islas React.

No tiene código JavaScript inline ni atributos `onclick`. Las acciones del host se
resuelven por delegación en `frontend/js/ui-acciones.js`.

## 2. Capas del frontend

### 2.1 Host legacy (transición)

| Archivo | Responsabilidad |
|---|---|
| `frontend/js/app.js` | Inicialización de MapLibre, mapas base, importar/exportar. |
| `frontend/js/host-legacy.js` | Sidebar, panel técnico, Dashboard y tabla de etiquetas. Extraído del HTML. |
| `frontend/js/ui-acciones.js` | Único listener de clic: `data-action`, `data-cat`, `data-etiqueta-id`. |
| `frontend/js/auth-client.js` | Login, sesión y pantalla de acceso. |
| `frontend/js/pwa.js` | Shell offline y cola de sincronización. |
| `frontend/js/catalogo/ftth-tipos.js` | Catálogo legacy y presets (`PRESETS_OLT/ODF/CABLE/SPLITTER/SWITCH`). |
| `frontend/js/mapa/ftth-mapa.js` | Objetos FTTH: colocación, selección, propiedades y guardado. |
| `frontend/js/ftth-carpetas.js` | Carpetas y capas del proyecto. |

### 2.2 Islas React + shadcn/ui (destino)

- Código en `ui/src/islands/`, entrada en `ui/src/islands-entry.tsx`.
- Build a `/ui-islands/islands.js` + `islands.css` con vendors separados en
  `chunks/` (React, Radix, iconos) para cachear y reducir el entry.
- CSS aislado bajo `.shadcn-island`; estilos globales solo para el host.
- El puente preserva contratos globales (`...prev`): `FTTHTipos`, `FTTHPersonalizacion`,
  `FTTHFibraInspector`, `ShadcnIslands`, etc.
- Toda UI nueva o modernizada debe vivir aquí, sin `innerHTML`.
- Emergentes: usar los shells compartidos (`WindowShell`, `PanelShell`,
  `ModalShell`, `PopupShell` + `ShellHeader`) y los controles shadcn/ui. Guía y
  muestra en [`MOTOR_ESTILO_EMERGENTES.md`](./MOTOR_ESTILO_EMERGENTES.md).

### 2.3 Motores congelados

No se reescriben de golpe; solo cambios puntuales con smoke obligatorio:

- `frontend/js/ftth-pop-papel.js` — cajas, mangas y empalmes.
- `frontend/js/pop/v25-nativo-engine.js` — armario/rack/panel dinámico/matriz.
- `frontend/js/trazabilidad/ftth-luz-global.js` — lámparas y potencias.
- `frontend/js/pop/entrada.js` — carga y puente del motor nativo.

### 2.4 Diagramas e inspectores

`frontend/js/diagrama/`: hilos, fibra, splitter, fusiones y diagrama general.
Consumen el estado del motor y no duplican reglas ópticas.

## 3. Backend (autoridad)

- `backend/app/main.py` monta FastAPI y los routers.
- `backend/app/api/` expone el contrato HTTP. `ftth_tipos.py` normaliza tipos:
  ODF (`bandejas × puertos_bandeja`), cable (`normalizar_cable`), splitter
  (`división` y clase), OLT (`puertos_pon` modular).
- `backend/app/domain/reglas.py` y `trazabilidad_optica.py` son la fuente única de
  compatibilidad de puertos, pérdidas y presupuesto óptico.
- `backend/app/models/ftth_logica.py` define límites (splitters, ODF, cables).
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
  el rol con `FTTHAuth.canWrite()`, `data-rol` y el aviso “Solo lectura”.
- `ContextoMiddleware` añade `X-Request-ID` y logs; los errores incluyen
  `request_id`; `/api/ready` verifica la base de datos. Añade cabeceras de
  seguridad (`nosniff`, `SAMEORIGIN`, `Referrer-Policy`, HSTS en HTTPS).
- La migración `0020` crea índices compuestos por tenant/proyecto/estado.

Regla: si una validación existe en el backend, el frontend **no** la reimplementa;
solo la refleja para comodidad (p. ej. sugerir atenuación).

## 4. Flujos clave

### Mapa
`app.js` inicializa MapLibre → `FTTHMapa.init()` → clics del panel
(`data-cat`) → `FTTHMapa.seleccionarObjeto()` → picker del catálogo.

### Catálogo de tipos
`#btn-menu-tipos` (listener en `ftth-tipos.js`) → isla `TiposCatalogIsland`
→ presets leídos de `window.FTTHTipos` → guardado en `/api/tipos/` → normalización
en backend → `ftth:tipos-updated`.

### Armario
`FTTHPopPapel.abrir(id, {categoria:'armario'})` → motor nativo
(`v25-nativo-engine.js`) → panel dinámico / matriz / rack(retirado, redirige a dyn)
→ estado de bandejas en `dyn.bandejasCerradas` (`localStorage` por armario).

### Caja / manga / cable
Motor `ftth-pop-papel.js` + inspectores de diagrama; sin reglas duplicadas.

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
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
cd ui; npm.cmd run build
python backend/tests/e2e/herramientas/smoke_motores.py --url http://127.0.0.1:<puerto>/
python backend/tests/e2e/herramientas/verificar_presets_olt_odf.py --url ...
python backend/tests/e2e/herramientas/verificar_odf_bandejas.py --url ...
python backend/tests/e2e/herramientas/verificar_host_sin_onclick.py --url ...
```

Capturas y evidencia en `docs/depuracion/`.

## 7. Deuda pendiente

- Migrar el resto de `host-legacy.js` a islas/tokens.
- Retirar CSS/JS intra-archivo sin uso (la auditoría actual no encontró archivos
  huérfanos ni funciones muertas fuera de `toggleSubmenuTipos`, ya eliminada).
- Fase E: PostgreSQL/PostGIS, API pública, webhooks y backups.
- Fase D real: adaptadores de fabricante (requiere equipo/credenciales).
- Fase C: granularidad fina de permisos por rol.
