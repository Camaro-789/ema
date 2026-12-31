---
name: anti-patch-refactor
description: >-
  Reglas para arreglar bugs en la causa raíz y no escribir código "a pata" ni miles de líneas.
  Úsala antes de agregar o modificar cualquier código en MapOLT / FiberMap.
---

# Skill: Anti-parche y refactor mínimo

> Regla reforzada: antes de crear UI/eventos/servicios, cumple también
> `.agents/skills/sin-basura-arquitectura/SKILL.md` (cero globals, cero eventos
> internos por `document`, cero diálogos nativos, cero `innerHTML`, cero
> `@ts-nocheck`/`@ts-ignore`, cero archivos legacy nuevos).

## Antes de escribir código
1. Buscar si ya existe un helper o módulo que haga lo mismo (`Select-String` en `backend/`, `frontend/`, `ui/`).
2. Reproducir el bug y nombrar la causa raíz en una frase. Si no se puede, no se edita.
3. Elegir el cambio más pequeño que elimine la causa. Preferir borrar código a agregarlo.

## Prohibido
- `setTimeout` / `requestAnimationFrame` para "arreglar" layout o posición.
- Reposicionar con JS un elemento después de montarlo (centrar con CSS flexbox).
- Copiar y pegar la misma lógica en otro archivo: se extrae un helper.
- Estilos inline repetidos: van a una clase CSS.
- Reusar una clase global (`.inspector`, `.modal`) fuera de su contexto original.
- Arreglar un síntoma en el frontend cuando la regla vive en el backend (y viceversa).

## Reglas permanentes (aplican a CUALQUIER solicitud futura en MapOLT / FiberMap)

### Arquitectura obligatoria
1. **Toda UI nueva o modificada vive en `frontend/src/islands/*.tsx`** con React 19 + TypeScript + Tailwind/shadcn.
2. **Datos/reglas puras compartidas** viven en `frontend/src/lib/**` (p. ej. `lib/catalogo/tipos.ts`, `lib/mapa/coordinates.ts`, `lib/rail/railController.ts`).
   - No crear constantes duplicadas entre JS legacy, React y backend: una sola fuente de verdad.
   - Los cálculos ópticos/normalizaciones críticas siguen en el backend o en un módulo TS único importado por todos.
3. **`frontend/index.html` es solo un shell** con puntos de montaje (`*-mount`) y CSS mínimo.
   - Prohibido agregar `onclick`, `<script>` inline, botones/modales/paneles con HTML manual, estilos inline nuevos o nuevos `<script src="js/...">` de UI.
   - Los controles flotantes del mapa, barra superior, rail izquierdo y panel derecho se montan desde `frontend/src/islands-entry.tsx`.
4. **Prohibido crear archivos legacy nuevos** en `frontend/js/` para UI, DOM, formularios, tablas o menús. Los motores clásicos existentes se empaquetan con `frontend/vite-legacy-plugin.ts` y reciben un facade interno; prohibido exponer contratos nuevos en el `window` real (`FTTH*`, `ShadcnIslands`, `map`, `currentProjectId`). Los adaptadores tipados viven en `frontend/src/lib/legacy/**` y los servicios en `frontend/src/lib/**`.
5. **Prohibido `innerHTML` nuevo** y prohibido construir DOM con strings. Para tablas/listas/árboles usar JSX y datos tipados. Para diálogos usar `Dialog`/`ModalShell`/`WindowShell`/`PopupShell`, no `window.prompt`/`window.confirm` ni `alert` nuevos.
6. **No crear un archivo nuevo si se puede extender un módulo existente.** Antes de crearlo, buscar helper/componente reutilizable (`grep` en `ui/src`, `frontend/js`, backend).
7. **Cero caminos paralelos:** al migrar una funcionalidad de legacy a isla, se elimina inmediatamente el fallback/archivo/HTML/CSS/script legacy y se actualizan los tests que lo referencien. No dejar código muerto "por si acaso".

### Flujo obligatorio antes de editar
1. Auditar todas las referencias (`git grep`) del archivo/función/global/endpoint en backend, frontend y `ui/src`.
2. Identificar si ya existe una isla/helper/módulo que cubra la necesidad; si existe, extenderlo.
3. Preferir borrar código sobre agregar. Si el cambio agrega lógica, debe reemplazar o simplificar lógica existente.
4. Mantener contratos internos solo para motores congelados; exponerlos en el facade interno (`lib/legacy`) y nunca en el `window` real. Documentarlos y evitar ampliarlos. Un test de arquitectura debe impedir que reaparezcan globals o scripts clásicos en `index.html`.

### Al terminar
- Verificar que no quedaron archivos legacy, selectores CSS muertos ni referencias a scripts eliminados.
- Añadir/actualizar pruebas unitarias/E2E para el contrato nuevo y para asegurar que el archivo legacy no reaparece.
- Pasar los gates de `AGENTS.md`: `npm run build`, `npm run lint`, `pytest` filtrado, E2E aplicables y `git status --porcelain backend/tachira_maps.db` vacío.

## Límites
- Archivo nuevo de más de ~400 líneas: dividir en módulos.
- Función de más de ~60 líneas: extraer pasos con nombre.
- Los archivos congelados de `AGENTS.md` no se reescriben: solo se desacoplan.

## Al terminar
- Confirmar que no se introdujo duplicación (buscar de nuevo).
- Pasar los 3 gates de `AGENTS.md`.
