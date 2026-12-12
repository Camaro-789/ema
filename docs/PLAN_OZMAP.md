# Plan de paridad funcional con OZMap

> **Objetivo:** que MapOLT/FiberMap sea **funcionalmente equivalente a OZMap**,
> no visualmente igual. Cero código "a pata": toda pantalla nueva vive en islas
> React + shadcn/ui y toda regla de negocio tiene autoridad en el backend.
>
> **Fecha:** 2026-12-10
> **Rama de trabajo:** `depuracion` → `main`
> **Base de referencia:** código real, rutas OpenAPI, tests y documentación del
> repositorio (no solo lo que prometen los documentos).

---

## 1. Principios rectores

1. **HTML/CSS no desaparecen.** El navegador siempre renderiza HTML/CSS. Lo que
   desaparece es la UI escrita a mano y la lógica duplicada. El HTML/CSS debe
   ser **generado** por componentes y motores a partir de datos y tokens.
2. **Una sola fuente de verdad por regla.** Compatibilidad de puertos, energía,
   trazabilidad, capacidad y validaciones viven en `backend/app/domain/`.
3. **Migración por rebanadas verticales.** Modelo → dominio → API → isla →
   comparación → flag → retiro del legado. Nunca reescribir de golpe.
4. **No borrar motores congelados sin prueba de paridad.** `pop_gestor_v25.html`,
   `pop-v25-mapolt-bridge.js`, `ftth-pop-papel.js`, `v25-nativo-engine.js` y
   `ftth-luz-global.js` se retiran solo con smoke test y comparación aprobada.
5. **Datos reales intactos.** `backend/tachira_maps.db` solo se toca con respaldo
   y orden explícita. Las pruebas usan copias o BD sintética.
6. **Gate obligatorio:** 100 % tests, build de islas y smoke de motores antes de
   declarar terminada una fase.

---

## 2. Estado actual medido

| Indicador | Valor |
|---|---|
| Rutas `/api` | ~80 (contrato OpenAPI blindado por tests) |
| Tests backend | 640 passed, 3 skipped, 2 deselected |
| Build islas | OK |
| Islas React | 16 en `ui/src/islands/` |
| Host legacy | `frontend/index.html` 2.067 líneas, 43 `onclick` |
| CSS legacy | 12 archivos, ~300 KB |
| JS legacy | 24 archivos, ~1,47 MB (incluye motores congelados) |
| Motores congelados | `ftth-pop-papel.js` (330 KB), `pop/v25-nativo-engine.js` (308 KB) |
| BD | SQLite, sin índice espacial ni paginación |
| Auth | JWT + roles + auditoría real |
| Export | GeoJSON / KML / CSV desde la BD real |
| Import | Convierte KML/GPX/CSV/WKT/GeoJSON, **no persiste** |
| Reportes | Solo Dashboard básico; rama `wip-fase5-reportes` sin fusionar |
| Operaciones de campo | No implementadas (Fase 4 saltada) |
| OLT/ONT | Solo inventario manual; sin integración |

### Documentación existente que este plan integra

- `docs/fase0/PLAN_FASES.md` — fases 0 a 7.
- `docs/depuracion/PLAN.md` — depuración y estabilización.
- `docs/paridad/MATRIZ_PARIDAD.md` — paridad del **armario** contra el v25.
- `docs/paridad/INFORME_PARIDAD.md` — evidencia lado a lado.
- `docs/paridad/ESTADO_NATIVO.md` — flags, motores y riesgos.

> **Aclaración importante:** la “paridad 100 %” documentada es contra el gestor
> legacy `pop_gestor_v25.html`, **no contra OZMap**. Este plan mide contra OZMap.

---

## 2.1 Resultados de la auditoría en vivo (Fase A)

- **Fecha:** 2026-12-10
- **Script:** `backend/tests/e2e/herramientas/auditoria_faseA.py`
- **Evidencia:** `docs/depuracion/auditoria_faseA/INFORME.md` + capturas
- **Entorno:** copia de la BD real (`data/auditoria_faseA.db`); la BD real no se tocó.

Resultado:

```text
42 PASS · 0 fallos de calidad · 0 SKIP · 7 brechas esperadas
```

Módulos que abrieron y respondieron correctamente:

- Login, mapa, selector de proyecto `sasa` y panel de capas.
- Dashboard con el proyecto en **0 elementos**.
- Flujo de postes: dos clics en modo UNO → **1 poste**, numerado **#1**,
  y al borrarlo el conteo vuelve a **0**.
- Motores: armario (OLT + splitter + cable), caja NAP (splitter + cable),
  inspector de fibra y diagrama lógico.
- Clientes: crear cliente, contrato, ONT, asignar/liberar puerto CTO,
  viabilidad y capa de clientes en el mapa.
- Exportación real: GeoJSON, KML y CSV.

Brechas confirmadas (coinciden con el plan, no son regresiones):

1. La importación convierte KML pero **no persiste** en el inventario.
2. Reportes: solo Dashboard básico; la rama `wip-fase5-reportes` no está fusionada.
3. Operaciones de campo: no existen.
4. Integración OLT/ONT: solo inventario manual.
5. Fotos reales: `GET /fotos` devuelve `[]`.
6. Multiempresa/tenant: aislamiento por proyecto implementado (raíz).
7. PostGIS/índice espacial: SQLite sin escala espacial.

Evidencia visual:

- `docs/depuracion/auditoria_faseA/03_dashboard.png`
- `docs/depuracion/auditoria_faseA/05_motor_armario.png`
- `docs/depuracion/auditoria_faseA/06_motor_caja.png`
- `docs/depuracion/auditoria_faseA/11_puerto_asignado.png`
- `docs/depuracion/auditoria_faseA/13_mapa_clientes.png`

---

## 3. Matriz funcional frente a OZMap

Leyenda: ✅ implementado y probado · 🟡 parcial · ❌ falta.

### 3.1 Red y mapa

| Función OZMap | Estado | Evidencia / brecha |
|---|---|---|
| Mapa GIS con mapas base y búsqueda de lugar | ✅ | MapLibre + Nominatim |
| Proyectos y cambio de proyecto | ✅ | `ProjectManagerIsland`, `/api/v1/maps/projects` |
| Capas, carpetas, visibilidad y drag & drop | ✅ | `ftth-carpetas.js`, `#folders-panel` |
| Colocación, edición, movimiento y borrado de elementos | ✅ | `ftth-mapa.js`; bug de postes duplicados corregido |
| Postes | ✅ | CRUD real; numeración reiniciable |
| Cajas NAP / CTO | ✅ | Incluye splitter interno |
| Mangas / cierres | ✅ | Motor de manga |
| Armarios / POP | ✅ | Motor nativo rack/papel/matriz |
| Cables y ductos | ✅ | Trazado, extremos, ruta y postes intermedios |
| Catálogo de tipos, colores, etiquetas, plantillas | ✅ | `ftth_tipos`, `ftth_colores`, `ftth_etiquetas` |
| Ductos con capacidad y ocupación | 🟡 | Se dibujan; falta capacidad/ocupación y obra civil |
| Planificación de red futura | 🟡 | `estado_implantacion`; falta módulo de demanda/plan |
| Escala: PostGIS, tiles, paginación | 🟡 | Paginación en operaciones; PostgreSQL/PostGIS pendiente |

### 3.2 Fibra y óptica

| Función OZMap | Estado | Evidencia / brecha |
|---|---|---|
| Hilos y código de 12 colores | ✅ | `ftth_cable_fibras`, paleta EIA-598-A |
| Empalmes y extremos | ✅ | `ftth_fibra_extremos`, `ftth_empalmes` |
| División y sangrado de cables | ✅ | `/cables/{id}/dividir`, `/sangrar` |
| Trazabilidad de cadena y continuidad | ✅ | `trazabilidad_optica.py`, `/continuidad-hilo` |
| Cálculo de energía y umbrales dBm | ✅ | `reglas.py`, DTO de diagrama |
| Linterna / flujo de luz | ✅ | `ftth-luz-global.js`, `/api/traza-luz` |
| Reservas y holguras de cable | 🟡 | `reserva_A_m`/`reserva_B_m` en tipo (UI) y validación backend; falta edición por elemento |
| Validación de red | ✅ | `/api/proyectos/{id}/validacion-red` (falta exponerla mejor en UI) |

### 3.3 Clientes y comercial

| Función OZMap | Estado | Evidencia / brecha |
|---|---|---|
| Registro de clientes y búsqueda | ✅ | `clientes.py` + `ClientesIsland` |
| Contratos / servicios | ✅ | `ftth_contratos` |
| ONT/ONU | ✅ | `ftth_onts` |
| Puertos CTO: asignar, reservar, liberar | ✅ | `ftth_cliente_puertos` |
| Viabilidad por cercanía | ✅ | `/api/clientes/viabilidad` |
| Capa de clientes en el mapa | ✅ | `ftth-clientes-layer` |
| Historial del cliente | ✅ | Auditoría real |
| Asignación de puerto haciendo clic en el mapa | 🟡 | Hoy se hace desde la ficha |
| Reserva temporal con expiración | ❌ | No existe |
| Reporte de ocupación por CTO/zona | ❌ | Depende de Fase B |

### 3.4 Operación y empresa

| Función OZMap | Estado | Evidencia / brecha |
|---|---|---|
| Login, roles y auditoría | ✅ | `auth.py`, `auditoria` |
| Órdenes de trabajo / OS | ✅ | CRUD, estados, SLA, checklist y evidencias |
| Cuadrillas, agenda, prioridad y SLA | ✅ | Cuadrillas, agenda, prioridad y SLA |
| Evidencias/fotos, checklist y firma | ✅ | Fotos de orden, checklist y firma |
| PWA / modo offline | ❌ | No existe |
| Reportes y dashboards avanzados | ✅ | Reportes, Excel/CSV/PDF y KPIs en Dashboard |
| Exportación PDF/Excel/KMZ y programada | ✅ | PDF, Excel, CSV, KML, KMZ y programados |
| Importación con mapeo y persistencia | ✅ | Persistencia, mapeo CSV y deduplicación |
| Integración OLT/ONT y alarmas | 🟡 | Adaptador simulado + inventario/alarmas; falta adaptador real |
| Aprovisionamiento y baja automática | 🟡 | Alta de ONU; falta baja y aprovisionamiento real |
| Multiempresa (`tenant`) | 🟡 | Aislamiento por proyecto/elemento + módulos; falta defensa en tablas hijas |
| Permisos por proyecto/entidad | ❌ | Roles globales solamente |
| API pública, webhooks, ERP/CRM | ❌ | No existe |
| Backups y restauración desde UI | ❌ | Botones falsos retirados |

### 3.5 Calidad de la UI

| Aspecto | Estado | Brecha |
|---|---|---|
| Islas React + shadcn/ui | ✅ | 16 islas operativas |
| Cero UI nueva con `innerHTML` | 🟡 | Regla vigente; host legacy aún contiene `onclick` |
| Tokens de diseño y CSS único | 🟡 | 12 CSS legacy conviviendo con Tailwind |
| Un solo motor por pantalla | 🟡 | Armario nativo sin iframe; caja/manga legacy |
| Undo/redo | ❌ | Persistencia transaccional, sin deshacer |
| Accesibilidad y teclado | 🟡 | Parcial en islas; legacy sin revisar |

---

## 4. Brechas priorizadas

### P0 — Bloquean la paridad funcional
1. **Operaciones de campo (OS, cuadrillas, agenda, SLA, evidencias, offline).**
2. **Reportes reales (ocupación, capacidad, cobertura, salud, PDF/Excel).**
3. **Importación real con mapeo, vista previa y persistencia.**
4. **Integración OLT/ONT (inventario, alarmas, aprovisionamiento).**

### P1 — Necesarias para operar en serio
5. Fotos/evidencias con almacenamiento y permisos.
6. Multiempresa y permisos por proyecto.
7. PostGIS/PostgreSQL, tiles y paginación.
8. API pública/webhooks e integraciones.

### P2 — Deuda técnica y acabado
9. Retirar el fallback iframe y motores duplicados.
10. Consolidar CSS/tokens y migrar el host legacy.
11. Undo/redo y versiones restaurables.
12. Backups reales y restauración.

---

## 5. Fases de ejecución

### Fase A — Cerrar la depuración y tener la verdad

**Objetivo:** dejar `main` estable y una auditoría funcional verificable.

Tareas:
- [ ] Fusionar/limpiar `depuracion` → `main`.
- [x] Terminar la prueba de conexión del armario desde la UI (no solo API).
      `backend/tests/e2e/herramientas/smoke_armario_ui.py`.
- [x] Confirmar que un clic coloca un solo objeto y que el borrado baja el conteo.
- [x] Decidir el destino del fallback iframe del armario: ya no existe
      (eliminado en `e892b62`); el motor nativo es la única ruta
      (ver `docs/arquitectura/MOTORES_POR_CATEGORIA.md`).
- [x] Auditoría en vivo con Playwright: mapa, postes, caja, manga, armario,
      cable, clientes, exportación e importación. Capturas por módulo.
- [x] Convertir esta matriz en un checklist con PASS/FAIL y evidencia
      (`docs/depuracion/auditoria_faseA/INFORME.md`).
- [x] Documentar qué motor está activo por categoría
      (`docs/arquitectura/MOTORES_POR_CATEGORIA.md`).

**Aceptación:** 640+ tests verdes, build OK, smoke de motores OK y matriz con
evidencia real (no supuestos).

### Fase B — Reportes e importación (Fase 5)

**Objetivo:** que los datos sirvan para decidir y que se pueda entrar/salir del
sistema sin trabajo manual.

Tareas:
- [x] Retomar `wip-fase5-reportes` y fusionarla de forma controlada.
- [x] Reportes: ocupación por CTO, capacidad, cobertura, salud de red.
- [x] Exportación GeoJSON/KML/CSV, Excel (XLSX) y PDF por impresión.
- [x] Reportes programados (diaria/semanal/mensual) y Excel nativo.
- [x] Importación persistente: vista previa, validación de tipo/geometría,
      deduplicación por coordenada/nombre y guardado real en el inventario.
- [x] Mapeo manual de columnas para CSV (latitud, longitud y nombre).
- [x] Exponer la validación de red en la UI (pestaña “Salud de red”).
- [x] Dashboard con KPIs reales (puertos, clientes, fibra y salud).

**Aceptación:** un reporte de ocupación coincide con la BD; un KML/CSV importado
aparece en el mapa y se puede editar; “Exportar red” sigue exportando datos reales.

**Avance 2026-12-10:** Fase B cerrada: reportes, Excel, CSV, programados,
mapeo CSV y KPIs verificados en vivo (`docs/depuracion/reportes_faseB/`,
`docs/depuracion/importacion_red/`).

### Fase C — Operaciones de campo (Fase 4)

**Objetivo:** cubrir la brecha funcional más grande frente a OZMap.

Tareas:
- [x] Modelo de órdenes de trabajo: tipo, estado, prioridad, SLA y fechas.
- [x] Cuadrillas, agenda, prioridad y SLA.
- [x] Evidencias: fotos, checklist y firma digital.
- [x] PWA: shell offline, caché de API y cola de estado/checklist (evidencias requieren red).
- [x] Tablero de cumplimiento y vencimientos.
- [x] Permisos por rol: lectura vs escritura global en todos los routers de negocio.

**Aceptación:** una OS se crea, se asigna, se ejecuta desde el móvil, guarda
evidencias y queda auditada; funciona sin conexión y sincroniza al volver.

**Avance 2026-12-11:** agenda, firma digital, roles y PWA offline implementados
y verificados en `docs/depuracion/pwa_offline/`.

**Avance 2026-12-11:** Fase C completa: órdenes, cuadrillas, agenda, estados,
SLA, checklist, evidencias, firma, roles y PWA offline. Verificado en
`docs/depuracion/operaciones_faseC/` y `docs/depuracion/pwa_offline/`.

**Avance 2026-12-11:** permisos de escritura por rol aplicados a todos los
routers de negocio (`lectura` solo consulta; admin/ingeniero/supervisor/técnico
escriben). Ver `docs/depuracion/permisos_faseC/`.

### Fase D — Integración OLT/ONT (Fase 6)

**Objetivo:** que el inventario real de la OLT coincida con el mapa.

Tareas:
- [x] Interfaz de adaptador por fabricante (`OltAdapter`).
- [x] Adaptador simulado completo; falta adaptador real (Huawei/ZTE/Nokia/Fiberhome).
- [x] Adaptador HTTP genérico configurable (`base_url`, token) y baja de ONU.
- [x] Inventario de ONU/ONT, estado, potencia y alarmas.
- [x] Aprovisionamiento (alta) de ONU; falta baja real.
- [ ] Sincronización documentada vs. real y resolución de conflictos.

**Aceptación:** una OLT de laboratorio sincroniza puertos y ONUs sin
intervención manual y las alarmas aparecen en el elemento correcto.

**Avance 2026-12-11:** contrato `OltAdapter`, adaptador simulado, adaptador HTTP
genérico, inventario, alarmas, alta y baja de ONU. Verificado en
`docs/depuracion/olt_faseD/`. Los adaptadores de fabricante requieren
credenciales y equipo real.

### Fase E — Escala y empresa

**Objetivo:** que aguante varios proyectos y varias empresas.

Tareas:
- [ ] Migrar a PostgreSQL/PostGIS (docker-compose y guía listos en `docs/arquitectura/postgis/`; falta ejecutar la migración).
- [x] Paginación en listados grandes (operaciones); tiles vectoriales pendientes.
- [x] Aislamiento por proyecto (map_projects + ftth_elementos) y módulos con tenant_id.
- [x] Defensa en profundidad: `tenant_id` directo en tablas hijas y panel de empresas.
      `tenant_id` en 11 tablas del motor + asignación automática y panel de
      empresas (`docs/depuracion/tenant_hijas/`, `tenant_panel/`).
- [ ] API pública documentada, webhooks e integraciones.
      Avance 2026-12-12: contrato documentado en `docs/arquitectura/API_PUBLICA.md`
      (auth, roles, multiempresa, endpoints, errores). Faltan webhooks y claves API.
- [x] Backups reales y restauración: `scripts/backup_db.py` + `scripts/restore_db.py` con verificación SQLite y soporte PostgreSQL.

**Aceptación:** un proyecto con miles de elementos carga con fluidez; un usuario
solo ve y modifica lo que le corresponde; un backup se restaura sin pérdida.

**Avance 2026-12-11:** respaldos y restauración implementados y probados en
SQLite (`backend/scripts/backup_db.py`, `restore_db.py`,
`backend/tests/unit/test_backups.py`); soporte PostgreSQL vía `pg_dump`/`pg_restore`.
Ver `docs/arquitectura/BACKUPS.md`.

### Fase F — Limpieza visual y técnica definitiva

**Objetivo:** una sola implementación por pantalla, sin código muerto.

Tareas:
- [ ] Migrar el host legacy a islas y tokens de diseño.
- [x] `pop_gestor_v25.html`, puente iframe y código muerto retirados.
- [x] Armario: CSS/JS legacy de propiedades retirados (13.4 KB CSS + 44 KB JS) sin cambio visual.
- [x] Personalización: CSS/JS legacy retirados (10.7 KB CSS + 742 líneas JS) sin cambio visual.
- [x] Tipos de Objetos: `tipos-pro.css` retirado (37 KB), toast movido a `style.css` y archivo limpiado de una mezcla UTF-16.
- [x] Eliminar `onclick` inline del HTML: delegación en `frontend/js/ui-acciones.js`.
- [x] Mover el `<script>` inline del host a `frontend/js/host-legacy.js`.
- [x] Eliminar el resto de CSS/JS muerto: auditoría sin archivos huérfanos; retirada `toggleSubmenuTipos`.
- [ ] Regla permanente: cero UI nueva con `innerHTML`.
- [x] Documentar la arquitectura final (`docs/arquitectura/ARQUITECTURA_FINAL.md`).

**Aceptación:** una sola implementación por pantalla, sin fallback iframe, con
comparación visual y pruebas aprobadas.

**Avance 2026-12-11:** `onclick` inline eliminado del HTML y reemplazado por un
único listener de delegación (`frontend/js/ui-acciones.js`); el `<script>` inline
del host se movió a `frontend/js/host-legacy.js`. Auditoría de código muerto sin
archivos huérfanos. Arquitectura documentada en
`docs/arquitectura/ARQUITECTURA_FINAL.md`. Ver `docs/depuracion/fase_f/`.

---

## 6. Orden recomendado

```text
Fase A  →  Fase B  →  Fase C  →  Fase D  →  Fase E  →  Fase F
(verdad)   (datos)    (campo)    (OLT)      (escala)   (limpieza)
```

Motivo: primero saber con certeza qué funciona; luego cerrar el ciclo de datos
(reportes/importación); después la operación de campo, que es la brecha más
grande; al final integraciones, escala y limpieza.

---

## 7. Definition of Done (por fase)

Una fase se considera terminada solo si cumple **todo**:

1. `python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"` en verde.
2. `cd ui && npm.cmd run build` sin errores.
3. Smoke de motores OK sobre copia de BD.
4. Capturas antes/después de las pantallas tocadas.
5. Checklist manual del módulo aprobado.
6. No se rompió `sasa` ni los diagramas de armario/caja/manga.
7. La regla de negocio vive en el backend y tiene test.
8. No se agregó UI con `innerHTML` ni un motor nuevo duplicado.
9. Documentación actualizada (`docs/PLAN_OZMAP.md` y plan de fase).

---

## 8. Qué NO hacer

- No borrar `pop_gestor_v25.html` ni los motores congelados sin paridad probada.
- No reescribir la UI de golpe.
- No duplicar reglas de puertos/energía en el frontend.
- No tocar la BD real sin respaldo y orden explícita.
- No seguir agregando botones sin backend real.
- No confundir “paridad con el v25” con “paridad con OZMap”.

---

## 9. Próximo paso inmediato

Ejecutar la **Fase A**: auditoría en vivo con Playwright y checklist PASS/FAIL.
Con esa evidencia se ajustan las estimaciones de las fases B–F y se decide qué
módulo legacy se puede retirar primero.
