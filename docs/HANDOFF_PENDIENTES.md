# Handoff — qué falta y cómo hacerlo

> **Fecha:** 2026-12-11
> **Rama de trabajo:** `depuracion` (mergeada a `main`)
> **Último commit de catálogo:** `a912c5c feat(catalogo): presets de cable, splitter y switch en la isla`
> **Estado:** catálogo híbrido OLT/ODF/Cable/Splitter/Switch y bandejas ODF
> cerrados y verificados. Siguiente bloque: Fase F (limpieza) o Fase E (escala).

Este documento es la lista de relevo. Está pensado para que **otro agente**
continúe sin re-descubrir el contexto. Leer también:

- `AGENTS.md` (reglas obligatorias).
- `docs/PLAN_OZMAP.md` (plan de fases y matriz de paridad).
- `docs/depuracion/odf_bandejas/RESULTADO.md` (último bloque cerrado).
- `docs/depuracion/presets_olt_odf/RESULTADO.md` (catálogo híbrido OLT/ODF).

---

## 1. Qué ya está terminado (no rehacer)

- Fases A, B, C base: reportes/importación, operaciones de campo, PWA offline.
- Fase D base: contrato `OltAdapter`, adaptador simulado y HTTP genérico,
  inventario/alarmas, alta y baja de ONU.
- Fase E base: `tenant_id` en proyectos/elementos y módulos; etiquetas/colores aislados por tenant; paginación.
- Catálogo híbrido **OLT**: presets Huawei/ZTE/V-SOL/HSGQ/C-Data, ZTE C600
  modular, modo manual y editor de slots.
- Catálogo híbrido **ODF**: presets 12–144 y 48×8, conector y caras.
- Catálogo híbrido **Cable/Splitter/Switch**: presets de cable (drop/ASU/ADSS),
  splitters 1x2–1x64 con atenuación canónica y switches 8/16/24/48.
- **Bandejas ODF plegables** en panel dinámico y matriz (flechitas + botón
  “Bandejas ▸/▾”, estado por armario, 48×8 = 6×8 verificado).
- CSS legacy de Tipos/Personalización/Armario retirado en su mayoría.

**Gate vigente (todo en verde al cierre):**

```powershell
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"
cd ui; npm.cmd run build
```

---

## 2. Método de trabajo obligatorio (resumen de AGENTS.md)

1. **Auditar antes de editar**: `grep`/`Select-String` de la función, endpoint o
   variable en `backend/`, `frontend/` y `ui/` antes de tocar nada.
2. **Backend es la autoridad**: reglas de puertos, splitters, cables y
   presupuesto óptico viven en `backend/app/domain/`. El frontend no duplica reglas.
3. **No tocar la BD real** (`backend/tachira_maps.db`, contiene `sasa`).
   Usar copia sintética `backend/tests/tachira_maps_test.db` en `data/`.
4. **Motores congelados**: `frontend/js/pop/v25-nativo-engine.js` y
   `frontend/js/ftth-pop-papel.js` se editan con cambios mínimos y smoke obligatorio.
5. **UI nueva = isla React** en `ui/src/islands/` (React 19 + TS + Tailwind +
   shadcn/ui). Prohibido `innerHTML` nuevo.
6. **No entregar a medias**: si el cambio visual necesita datos, se ajustan
   backend, normalización, UI y tests en el mismo bloque.

---

## 3. Cómo levantar un entorno de prueba seguro

Nunca contra la BD real. Copia sintética + puerto libre:

```powershell
cd D:\Desktop\VS\ema
Copy-Item backend\tests\tachira_maps_test.db data\mi_prueba.db -Force
cd backend
$env:DATABASE_URL='sqlite:///../data/mi_prueba.db'
$env:AUTH_ENABLED='1'; $env:AUTH_SECRET='mi-secreto'
$env:ADMIN_USERNAME='admin'; $env:ADMIN_PASSWORD='12345678'
$env:AUDITORIA_ENABLED='1'
python -m uvicorn app.main:app --host 127.0.0.1 --port 8040
```

- Lanzarlo **en segundo plano con timeout largo** (2 h) para que no expire a
  mitad de un E2E.
- Al terminar: detener el proceso y borrar `data\mi_prueba.db`.
- Scripts E2E aceptan `--url`, `--username`, `--password`, `--proyecto`.
- Si un E2E toca estado del motor, limpiar **memoria y localStorage**:
  `dyn.bandejasCerradas = new Set(); dyn._bdFor = null; dyn.layout = {}; dyn._layFor = null;`

---

## 4. Pendientes priorizados

### PRIORIDAD 1 — Catálogo híbrido (COMPLETADO 2026-12-11)

Ya están cableados `PRESETS_CABLE`, `PRESETS_SPLITTER` y `PRESETS_SWITCH` en la
isla, con sus marcadores `preset_cable` / `preset_splitter` / `preset_switch`.
También se alineó la atenuación del splitter con el backend (1x8 = 10.7 dB) y se
añadió la guardia ODF `bandejas × puertos_bandeja`. Ver
`docs/depuracion/presets_olt_odf/RESULTADO.md`.

**Nota:** la vista rack está retirada en este motor: `switchView('rack')` redirige
a `dyn`. No hace falta probar un plegado separado en rack.

Lo que sigue se conserva como referencia de cómo se hizo; no hay que repetirlo.

Objetivo: que Cable, Splitter y Switch usen el mismo patrón preset + manual
que OLT/ODF. Hoy la isla solo cablea `PRESETS_OLT` y `PRESETS_ODF`.

#### 1.1 Cable (más fácil: el preset ya existe)

- **Dónde:** `frontend/js/catalogo/ftth-tipos.js` ya define `PRESETS_CABLE`
  (drops 1–8 hilos, ASU/ADSS 6–288) y `OP.presetsCable`.
- **UI:** `ui/src/islands/TiposCatalogIsland.tsx`
  - Ampliar `presetsDisponibles` para `activeCat === "cables" → t?.PRESETS_CABLE`.
  - Al elegir preset, mapear a propiedades del formulario:
    `estructura`, `total_hilos`/`fibras`, `looses`, `perfil`, `atenuacion`,
    `marca`, `modelo`, `codigo`, `nivel`, `colorImp`, `grosorImp`, `desc`.
  - Mantener “Personalizado / Manual” y no pisar valores editados a mano.
  - Si `estructura = drop`, forzar `looses = 1` (regla existente en la isla).
- **Backend:** revisar `backend/app/api/ftth_tipos.py` (normalización de cable)
  y `backend/app/domain/` para `estructura`/`looses`/`fibras`. Añadir test si falta.
- **Tests:**
  - `backend/tests/unit/test_presets_catalogo.py`: guardia de que cada preset
    produce props coherentes (fibras = looses × 12 salvo drop).
  - E2E nuevo o ampliar `verificar_presets_olt_odf.py` para crear un cable ADSS
    y un drop, y verificar total de fibras/estructura.

#### 1.2 Splitter y Switch (presets nuevos)

- **Dónde:** añadir `PRESETS_SPLITTER` y `PRESETS_SWITCH` en `ftth-tipos.js`,
  exportarlos en `OP` (junto a `presetsOlt`/`presetsOdf`).
  - Splitter: 1x2, 1x4, 1x8, 1x16, 1x32, 1x64; clase `AF`/`AC`; atenuación
    según `SPLITTER_LOSS_MAP` de la isla (no duplicar la tabla: leerla de una
    sola fuente si se puede).
  - Switch: 8/16/24/48 puertos, modelo de ejemplo, 1U/2U.
- **UI:** misma rama de `presetsDisponibles`; conservar el cálculo automático de
  atenuación del splitter y el modo manual.
- **Backend:** validar `division` (1x2…1x64) y `puertos`; si ya existe la regla
  en `backend/app/domain/reglas.py`, solo enlazarla y testearla.
- **Tests:** unit de presets + E2E de creación/edición.

#### 1.3 Consistencia ODF (guardia)

- Añadir test backend que rechace/normalice payloads incoherentes:
  `bandejas × puertos_bandeja != puertos` (el backend manda).
- Evitar que la isla pueda guardar un total distinto al calculado.

#### 1.4 Verificar plegado ODF en vista RACK (no aplica)

- `switchView('rack')` redirige a `dyn`; la vista rack está retirada.
- El plegado se verifica en dinámico y matriz (`verificar_odf_bandejas.py`).

**Aceptación de la prioridad 1 (cumplida)**

- Crear/editar Cable, Splitter y Switch en modo preset y manual.
- Al reabrir el tipo se conservan las propiedades.
- Diagramas de armario/caja/manga/cable siguen funcionando.
- Gate completo + capturas antes/después.

---

### PRIORIDAD 2 — Fase F: limpieza visual/técnica definitiva

Tareas abiertas en `docs/PLAN_OZMAP.md`:

- [ ] Migrar el host legacy a islas y tokens de diseño.
- [x] Eliminar `onclick` inline del HTML (delegación en `frontend/js/ui-acciones.js`).
- [x] Mover el `<script>` inline del host a `frontend/js/host-legacy.js`.
- [x] Auditar CSS/JS muerto: sin archivos huérfanos; retirada `toggleSubmenuTipos`.
- [ ] Regla permanente: cero UI nueva con `innerHTML`.
- [x] Documentar la arquitectura final (`docs/arquitectura/ARQUITECTURA_FINAL.md`).

**Hecho 2026-12-11:** el HTML ya no tiene `onclick` ni `<script>` inline; un único
listener resuelve `data-action`/`data-cat`. Verificado con
`verificar_host_sin_onclick.py` (`onclick en DOM: 0`). Ver
`docs/depuracion/fase_f/RESULTADO.md`.

**Cómo seguir con la limpieza fina (pendiente):**

1. Inventariar con `Select-String -Pattern 'onclick=' frontend/...` y buscar CSS/JS
   sin referencias (`grep` del nombre del archivo/clase).
2. Capturar pantalla antes con Playwright de cada módulo afectado
   (armario, caja, manga, tipos, propiedades, mapa).
3. Retirar en **commits pequeños y separados** por módulo; nunca todo de golpe.
4. Tras cada retiro: build + smoke de motores + comparación visual.
5. Si un módulo aún depende del legacy, dejarlo y documentar el motivo.

**Aceptación:** una sola implementación por pantalla, sin fallback iframe,
comparación visual aprobada.

---

### PRIORIDAD 3 — Fase E: escala y empresa

Abiertas:

- [ ] Migrar a PostgreSQL/PostGIS (guía y `docker-compose` en
      `docs/arquitectura/postgis/README.md`).
- [x] Defensa en profundidad: `tenant_id` directo en tablas hijas + panel de empresas.
      Hecho: 11 tablas del motor con `tenant_id` y herencia automática del
      proyecto, etiquetas/colores aislados y panel de empresas
      (`docs/depuracion/tenant_hijas/`, `tenant_catalogos/`, `tenant_panel/`).
- [x] API pública documentada, webhooks e integraciones.
      Hecho: contrato, claves de API y webhooks con outbox/firma
      (`docs/arquitectura/API_PUBLICA.md`, `docs/depuracion/webhooks/`).
- [x] Backups reales y restauración probada (`backend/scripts/backup_db.py`, `restore_db.py`, `docs/arquitectura/BACKUPS.md`).

**Cómo:**

1. PostGIS: seguir el README, migrar primero en una copia, correr la suite contra
   PostgreSQL en CI local y comparar conteos con SQLite.
2. Tenant: auditar cada tabla hija con `tenant_id` ausente; añadir migración
   Alembic + tests de aislamiento (usuario A no ve datos de B).
3. API pública: documentar en OpenAPI, sin romper las rutas existentes
   (`backend/tests/unit/test_frontend_llama_rutas_existentes.py`).
4. Backups: hecho en SQLite y con soporte PostgreSQL; falta probar contra una instancia real.

---

### PRIORIDAD 4 — Fase D: integración OLT real (bloqueada por hardware)

Abiertas:

- [ ] Adaptadores reales Huawei/ZTE/Nokia/Fiberhome.
- [ ] Sincronización documentada vs. real y resolución de conflictos.

**Cómo:** definir adaptador por fabricante detrás de `OltAdapter`, usar fixtures
grabados (JSON) para tests sin equipo, y dejar la conexión real detrás de
credenciales. No inventar APIs: validar con el manual del equipo.

---

### PRIORIDAD 5 — Fase C: permisos por rol (COMPLETADO 2026-12-11)

Se aplicó una regla global en `backend/app/auth.py` (`usuario_o_escritura`):
lectura autenticada para todos; escritura solo para admin/ingeniero/supervisor/
técnico. Está en todos los routers de negocio (`main.py`). Ver
`docs/depuracion/permisos_faseC/`.

**Pendiente menor:** granularidad por acción (p. ej. borrar solo supervisores) si
el negocio lo pide. El ocultamiento de escritura ya cubre Tipos, Clientes,
Operaciones, OLT, Reportes, Importar red y Proyectos.

El texto siguiente queda como contexto histórico de la verificación inicial.

---

### Backlog menor

- Exportación KMZ: **hecha** (`/api/export/red?formato=kmz`).
- Capacidad/ocupación de ductos y obra civil.
- UI de reservas/holguras de cable (`reserva_A_m`/`reserva_B_m`): tipo ya tiene campos; falta edición por elemento.
- Tiles vectoriales para mapas grandes.
- Exponer mejor la validación de red en la UI.

---

## 5. Cheat sheet de comandos

```powershell
# Suite obligatoria
cd D:\Desktop\VS\ema
python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"

# Build de islas
cd ui; npm.cmd run build

# Smokes E2E (servidor de prueba activo)
python backend\tests\e2e\herramientas\smoke_motores.py --url http://127.0.0.1:8040/
python backend\tests\e2e\herramientas\verificar_presets_olt_odf.py --url http://127.0.0.1:8040/
python backend\tests\e2e\herramientas\verificar_odf_bandejas.py --url http://127.0.0.1:8040/

# Sintaxis del motor antes de commit
node --check frontend\js\pop\v25-nativo-engine.js

# Commit y merge
git add <archivos>
git commit -m "feat(...): ..."
git checkout main; git merge --ff-only depuracion; git checkout depuracion
```

---

## 6. Trampas conocidas (ya nos pasaron)

- El servidor `uvicorn` en segundo plano expira si el timeout es corto → usar 2 h.
- PowerShell trata el `stderr` de git como error → validar `$LASTEXITCODE`.
- `pytest -q` redirigido puede no imprimir el resumen → confiar en el exit code.
- El estado de bandejas vive en memoria (`dyn._bdFor`) y en localStorage; limpiar
  ambos en los tests o el resultado depende de corridas anteriores.
- La flechita de una bandeja puede quedar fuera del viewport si el nodo está
  scrolleado; el botón **“Bandejas”** es la vía determinista en tests.
- No reutilizar puertos de servidores viejos (8032/8033 ya se usaron y expiraron).

---

## 7. Qué NO hacer

- No tocar `backend/tachira_maps.db` ni datos de `sasa`.
- No reescribir `v25-nativo-engine.js` ni `ftth-pop-papel.js` de golpe.
- No duplicar reglas de puertos/splitters en el frontend.
- No añadir UI nueva con `innerHTML` ni modales legacy.
- No agregar botones sin backend real.
- No marcar una fase como cerrada sin el gate completo y capturas.
