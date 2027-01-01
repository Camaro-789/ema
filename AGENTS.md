# AGENTS.md — Constitución de Ingeniería MapOLT / FiberMap FTTH

Estas reglas son **OBLIGATORIAS** en cada conversación, auditoría o modificación del repositorio `MapOLT / FiberMap`. Ningún agente o desarrollador puede saltárselas.

## 0. Disciplina de actuación y pruebas (prioridad sobre el resto)

Detalle en [`.agents/skills/agent-discipline/SKILL.md`](.agents/skills/agent-discipline/SKILL.md).

1. **Alcance mínimo:** haz solo lo pedido. No refactorices, renombres ni "mejores" nada fuera del pedido. Si el cambio exige tocar más de 3 archivos o cambiar un contrato (API/OpenAPI/modelo), explica el plan y espera confirmación.
2. **Pregunta antes de editar** si el pedido es ambiguo o hay dos interpretaciones con impacto distinto; si puedes avanzar con un supuesto reversible, decláralo en una línea.
3. **Pruebas por escalera:** durante la iteración corre solo el test del módulo tocado; ejecuta `python backend/scripts/gate.py` **una sola vez** antes de commitear/cerrar. Máximo **1 test de regresión** por bug corregido, salvo pedido explícito. No lances el gate en bucle.
4. **No toques** archivos no relacionados, WIP ajeno, `backend/tachira_maps.db` ni bases reales. Si algo falla y no es tuyo, repórtalo; no lo arregles sin pedirlo.
5. **Reporta con honestidad:** qué cambió, pruebas realmente ejecutadas, riesgos y siguiente paso.

---

## 1. Principio Rector: Cero Código "A Pata" y Cero Regresiones

1. **Prohibido parchear a ciegas:** Antes de editar cualquier archivo, es obligatorio auditar **todas** las referencias (`grep` / `Select-String`) de la función, endpoint, evento o variable global tanto en `backend/` como en `frontend/` y `ui/`.
2. **Prohibido entregar trabajos a medias:** Si un cambio visual requiere datos o validaciones del backend (o viceversa), se auditan ambos lados **antes** de escribir código.
3. **Respeto absoluto a los datos reales:**
   * `backend/tachira_maps.db` es la base de datos real de desarrollo (contiene el proyecto **`sasa`**, `Proyecto San Cristobal Centro`, etc.). **NUNCA** modificarla ni borrar registros mediante scripts de prueba.
   * Las pruebas automatizadas deben correr siempre contra BD sintética en memoria o transacciones con rollback.
4. **Frontend 100% TypeScript estricto (`frontend/js/` = 0 archivos, 0 `any`):**
   * Todos los motores (mapa, caja/manga, diagramas/fusiones, trazabilidad/luz global, armario POP v25 bajo `frontend/src/lib/pop/engine/**`, iconos, flags, basemap y PWA) y todas las islas React viven en TypeScript estricto bajo `frontend/src/` con **0 `any`**, **0 `as unknown as`**, **0 `window.*` de aplicación** y **0 archivos legacy en `frontend/js/`** (trinquete sellado en `0` en `backend/tests/unit/test_sin_basura_arquitectura.py`).
   * `frontend/vite-legacy-plugin.ts` y `frontend/js/pop/v25-nativo-engine.js` fueron eliminados definitivamente; las guardias de `test_sin_basura_arquitectura.py` y `test_arquitectura_sin_puente_global.py` prohíben cualquier archivo `.js` nuevo en `frontend/js/`.

---

## 2. Arquitectura Frontend (Patrón *Strangler Fig* + `shadcn/ui`)

1. **Un solo punto de entrada:** El servidor FastAPI sirve la aplicación completa en `http://127.0.0.1:8000/`.
2. **Prohibido crear UI nueva con `innerHTML`:** No se agregan nuevos modales, menús contextuales, tablas ni formularios con strings HTML en `frontend/index.html` o `frontend/js/`.
3. **Toda UI nueva o modernizada vive en `frontend/src/islands/`:**
   * Stack obligatorio: **React 19 + TypeScript estricto + Tailwind CSS v4 (sin preflight global) + `shadcn/ui` (Radix UI primitives) + `lucide-react`**.
   * **Aislamiento CSS:** Todos los estilos y portales Radix (`#shadcn-portal-root`) viven bajo `.shadcn-island` para garantizar **cero colisiones** con las hojas de estilo del mapa y los diagramas.
   * **Cero estética "Windows XP":** Evitar `<select>` nativos del navegador, `window.prompt()`, bordes negros duros (`border: 1px solid #000`) y estilos inline dispersos. Usar componentes compuestos de `shadcn/ui` (`Dialog`, `Select`, `ContextMenu`, `Popover`, `Tabs`, `Badge`, `Switch`, `Input`, `Textarea`, `ScrollArea`, `Separator`) con sistema de diseño moderno coherente con OZMap (cabeceras navy `#09192d`, superficies limpias `#ffffff` / `#f8fafc`, acento `#0085c8`, bordes suaves `#e2e8f0`, tipografía `Inter` + `monospace` para datos ópticos/GPS).
4. **Cero puente global:** prohibido exponer `window.FTTH*`, `window.ShadcnIslands`, `window.map`, `window.currentProjectId` o cualquier API de la aplicación en el `window` real. Los motores TS comparten un facade interno (`frontend/src/lib/legacy/**`); las islas consumen servicios TS (`lib/app`, `lib/auth`, `lib/map`, `lib/project`, `lib/layers`, `lib/rail`, `lib/catalogo`) y los adaptadores tipados de los motores. Las pruebas E2E importan la API pública del bundle (`app`) sin crear globals productivos.
5. **Reglas permanentes anti-basura (ver `.agents/skills/anti-patch-refactor/SKILL.md`, `.agents/skills/sin-basura-arquitectura/SKILL.md` y `.agents/skills/ozmap-feature-checklist/SKILL.md`):**
   - Toda UI nueva/modificada va en `frontend/src/islands/` o `frontend/src/components/ui/`; nunca HTML manual en `index.html` ni scripts UI nuevos en `frontend/js/`.
   - La lógica pura/compartida va en `frontend/src/lib/**` (TS) con fuente única; no duplicar presets, reglas ni constantes.
   - Prohibido `innerHTML`, `onclick` inline, `prompt/confirm/alert`, `@ts-nocheck`, `@ts-ignore`, `@ts-expect-error`, eventos internos por `document` y scripts inline nuevos. Usa `useDialogs()`, `appEvents` y los servicios de `lib/**`.
   - `backend/tests/unit/test_sin_basura_arquitectura.py` mantiene guardias **trinquete** (solo pueden bajar): lista cerrada de archivos en `frontend/js/`, diálogos nativos, eventos en `document`, accesos `window.*` y lista cerrada de globals, y `any`/`as unknown as` en `frontend/src/`.
   - Al migrar, eliminar el fallback/archivo/HTML/CSS legacy en la misma entrega, bajar los topes del trinquete y actualizar las pruebas de contrato.
6. **Estándar de ventanas (ver [`docs/arquitectura/VENTANAS_ESTANDAR.md`](docs/arquitectura/VENTANAS_ESTANDAR.md)):**
   - Toda ventana, panel, modal, menú o confirmación nueva se pide al motor React con `WindowShell`, `PanelShell`, `ModalShell` o `PopupShell` (y `useDialogs()` para confirmar/capturar); prohibido fabricar ventanas con DOM directo o con `z-index` propios.
   - Los z-index salen de `frontend/src/lib/ui/zLayers.ts` (`Z_LAYER` / `Z_CLASS`); `Escape` se coordina con `useShellLayer` (`frontend/src/lib/ui/shellStack.ts`).
   - `backend/tests/unit/test_estandar_ventanas.py` mantiene el trinquete de ventanas DOM directo y de clases `z-[...]` escritas a mano: solo pueden decrecer.
7. **Estándar de iconos y cursores contextuales (ver [`docs/arquitectura/ICONOS_Y_CURSORES.md`](docs/arquitectura/ICONOS_Y_CURSORES.md)):**
   - Todo icono nuevo de UI se registra e importa desde `frontend/src/lib/ui/icons.ts` (reexportando `lucide-react` o componentes vectoriales FTTH de `frontend/src/components/ui/ftth-icons.tsx`); prohibido `<svg>` sueltos, clases `fa-*` nuevas o emojis/símbolos Unicode usados como iconos en UI. Usar tamaños consistentes `16`/`20`/`24` (`ICON_SIZES`) y `currentColor`.
   - Todo cursor contextual pasa por `frontend/src/lib/ui/cursors.ts` (`getCursor` / `applyCursor` / constantes `Cursor*`, con activos SVG en `frontend/public/cursors/`); prohibido escribir `cursor: url(...)` directo fuera de `cursors.ts`.
   - `backend/tests/unit/test_estandar_iconos.py` mantiene el trinquete mientras existan migraciones pendientes (solo puede decrecer).
8. **Deuda congelada (ver [`docs/arquitectura/DEUDA_CONGELADA.md`](docs/arquitectura/DEUDA_CONGELADA.md)):**
   NO modificar, migrar ni refactorizar ninguno de los módulos listados en docs/arquitectura/DEUDA_CONGELADA.md salvo que el usuario lo pida explícitamente en el mensaje. Si una tarea los toca indirectamente, detenerse y preguntar antes de editar.

---

## 3. Estándares de Ingeniería FTTH (Nivel OZMap)

Toda lógica de red óptica debe respetar [`.agents/skills/ftth-ozmap-design/SKILL.md`](.agents/skills/ftth-ozmap-design/SKILL.md):
* **Autoridad en el Backend:** Las reglas de compatibilidad de puertos (`backend/app/domain/reglas.py`), normalización de cables (`con_buffer` / `drop`), límites de splitters (`1x2` a `1x64`, clase `AF` vs `AC`), y cálculo de presupuesto óptico / trazabilidad (`backend/app/domain/trazabilidad_optica.py`) tienen una única fuente de verdad en el servidor.
* **Contrato OpenAPI Blindado:** Mantener intactas las **111 rutas OpenAPI** verificadas por `backend/tests/unit/test_frontend_llama_rutas_existentes.py`. Cualquier ruta auxiliar de archivos estáticos debe declararse con `include_in_schema=False`.

---

## 4. Gate de Verificación Obligatorio (Antes de Responder "Listo")

Comando único obligatorio: `python backend/scripts/gate.py` (ejecuta los 4 primeros cheques y verifica que `backend/tachira_maps.db` siga intacta).

1. **Build Frontend Islas:** `cd frontend && npm.cmd run build` $\rightarrow$ 0 errores de TypeScript, 0 errores de Vite.
2. **Lint Frontend Islas:** `cd frontend && npm.cmd run lint` $\rightarrow$ 0 errores y warnings $\le$ `MAX_LINT_WARNINGS` en `backend/scripts/gate.py` (trinquete hacia 0).
3. **Tests Unitarios UI (Node 24 TS):** `cd frontend && npm.cmd run test` $\rightarrow$ 100% en verde (62/62 tests de lógica pura; `npm.cmd run test:coverage` reporta cobertura).
4. **Suite de Pruebas Backend + Guardias Frontend:**
   `python -m pytest backend/tests -q` $\rightarrow$ **100% en verde (799 tests colectados: 795 passed, 4 skipped, exit 0)**.
5. **Suite E2E Smoke:** `python backend/scripts/run_e2e_smoke.py` $\rightarrow$ 22/22 scripts en verde sobre copia sintética.
6. **Verificación de No-Regresión en Proyecto `sasa`:** Confirmar que no se rompieron cables, diagramas de Armario/Caja/Manga, lámparas/potencias ni inspectores.

> Durante migraciones usar `gate.py --fast`. `gate.py` completo (`gate.py` / `--full`) solo antes de commit final o release.
> Commits atómicos con `git add` explícito (prohibido `git add .`); revisar `git status --short` antes de commitear.
> Pickers, ventanas y modales nuevos: siempre isla React (`ModalShell`/`WindowShell`/`PanelShell`) + `Z_CLASS` (`zLayers`) / `shellStack`; prohibido DOM legacy y `z-[...]` hardcodeado.
