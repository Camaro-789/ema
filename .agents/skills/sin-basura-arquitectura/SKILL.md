---
name: sin-basura-arquitectura
description: >-
  Reglas para evitar nueva basura en MapOLT / FiberMap: sin globals en window,
  sin eventos internos por document, sin diálogos nativos, sin innerHTML,
  sin supresiones de tipos y sin archivos legacy nuevos. Úsala antes de crear
  o modificar cualquier módulo, UI, evento, contrato o prueba.
---

# Skill: Cero basura nueva (obligatoria)

Aplica a toda modificación en `frontend/src/`, `frontend/`, `backend/tests/` y docs.
La deuda histórica se puede retirar por partes, pero **nunca se agrega basura nueva**.

## 1. Prohibido agregar

- **Globals de aplicación**: nada de `window.FTTH*`, `window.ShadcnIslands`,
  `window.map`, `window.currentProjectId`, `window.currentProjectName`,
  `window.abrirPopNativo`, `window.open*Modal` ni similares en el `window` real.
  Los motores legacy solo ven el facade interno de `frontend/src/lib/legacy/windowFacade.ts`.
- **Eventos internos por `document` o `window` real**: prohibido
  `document.dispatchEvent(new CustomEvent("ftth:..."))`,
  `document.addEventListener("ftth:...")`, `document.addEventListener("project-changed")`
  o eventos de UI en `window`. Usa `appEvents` (`frontend/src/lib/events/appEvents.ts`)
  o el store correspondiente.
- **Diálogos nativos**: prohibido `window.prompt`, `window.confirm`, `window.alert`
  (o sus formas sin `window.`). Usa `useDialogs()` de
  `frontend/src/components/ui/confirm-dialog.tsx` o un `ModalShell`/`Dialog`.
- **Construcción manual de UI**: prohibido `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `dangerouslySetInnerHTML`, `onclick="..."` inline, o
  `document.createElement` para pantallas nuevas. Toda UI nueva o modificada va
  en `frontend/src/islands/*.tsx` o `frontend/src/components/ui/*.tsx` con React + shadcn/ui.
- **Supresiones de tipos**: prohibido `@ts-nocheck`, `@ts-ignore`, `any` nuevo
  innecesario. Si un archivo migrado tenía `@ts-nocheck`, se tipa o se elimina.
- **Archivos legacy nuevos**: prohibido crear `frontend/js/**/*.js` nuevos o
  volver a cargar scripts clásicos con `<script src="js/...">` en `index.html`.
  Los motores existentes se empaquetan con `frontend/vite-legacy-plugin.ts`.
- **Basura muerta**: si eliminas el último consumidor de un helper, global,
  evento, archivo, CSS o contrato, bórralo en la misma entrega. Nada de
  “fallback por si acaso” ni copias paralelas.
- **Lógica duplicada**: presets, colores, reglas ópticas, categorías, filtros y
  permisos viven en una sola fuente (`frontend/src/lib/**` o backend). No copiar
  listas a otro archivo.
- **Red y sesión**: usa `frontend/src/lib/auth/session.ts`, `lib/api.ts`,
  `lib/project/currentProject.ts` y `lib/map/mapService.ts`; no leas globals
  ni dupliques el manejo de tokens.

## 2. Arquitectura obligatoria

- **Un solo árbol React**: `frontend/src/app/AppShell.tsx` montado una sola vez en
  `frontend/src/islands-entry.tsx`; el estado compartido vive en
  `frontend/src/lib/app/appController.ts` y los stores de `frontend/src/lib/**`.
- **Motores legacy**: solo a través de los adaptadores tipados de
  `frontend/src/lib/legacy/contracts.ts`; el facade interno es el único borde.
  Los motores legacy usan delegación de eventos (`data-v25e-*`); prohibido
  `new Function` y los atributos `onclick="..."` inline incluso en congelados.
- **Proyecto activo**: `currentProject` es la fuente única; el facade delega
  `currentProjectId/currentProjectName` para los motores.
- **UI**: shells compartidos (`WindowShell`, `PanelShell`, `ModalShell`,
  `PopupShell`) y controles shadcn/ui. Nada de estilos “Windows XP”.

## 3. Antes de editar

1. Busca si ya existe helper/módulo: `git grep` en `ui/src`, `frontend/js` y backend.
2. Identifica la causa raíz y el cambio más pequeño que elimina el problema.
3. Si tocas un motor congelado, limita el cambio a un contrato mínimo y ejecuta
   el smoke correspondiente.

## 4. Guardias automáticas (deben pasar)

```powershell
python -m pytest backend/tests/unit/test_sin_basura_arquitectura.py `
  backend/tests/unit/test_arquitectura_sin_puente_global.py `
  backend/tests/unit/test_arquitectura_sin_puente_catalogo.py -q
```

Ellas prohíben `@ts-nocheck`, `@ts-ignore`, diálogos nativos, `innerHTML` en
islas/componentes, eventos internos por `document`, `new Function`, manejadores
inline, globals de aplicación y scripts legacy nuevos.

Comandos útiles de auditoría rápida:

```powershell
git grep -nE "window\.(FTTH|ShadcnIslands|map\b|currentProject)|document\.dispatchEvent|innerHTML|@ts-nocheck|@ts-ignore" -- ui/src frontend/index.html
git grep -nE "prompt\(|confirm\(|alert\(" -- ui/src
```

## 5. Gate de entrega

- `npm.cmd --prefix frontend run build` → 0 errores.
- `npm.cmd --prefix frontend run lint` → 0 errores (warnings nuevos no aceptados).
- `python -m pytest backend/tests -q -q`
- `python backend/scripts/run_e2e_smoke.py` (12/12).
- `git status --porcelain backend/tachira_maps.db` vacío.
- No commitear WIP ajeno; separar hunks propios si un archivo está compartido.
