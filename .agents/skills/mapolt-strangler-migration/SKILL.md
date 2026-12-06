---
name: mapolt-strangler-migration
description: >-
  Manual técnico de arquitectura y migración progresiva (Patrón Strangler Fig) para MapOLT / FiberMap.
  Define el inventario de motores congelados, los contratos globales que no se pueden romper,
  y el procedimiento estándar para construir nuevas islas shadcn/ui sin regresiones.
---

# Skill: Migración Progresiva MapOLT (Patrón Strangler Fig + shadcn/ui)

Usa esta skill siempre que vayas a migrar, rediseñar o crear módulos de interfaz en `MapOLT / FiberMap`.

---

## 1. Mapa de Motores del Sistema (Qué NO Romper)

| Módulo | Ubicación | Estado | Responsabilidad Crítica |
| :--- | :--- | :---: | :--- |
| **Motor de Mapa GIS** | `frontend/js/mapa/ftth-mapa.js` (152 KB) | Activo | MapLibre GL, cables multi-poste, luminarias, menú contextual, popups. |
| **Motor Cajas/Mangas** | `frontend/js/ftth-pop-papel.js` (315 KB) | Congelado | Canvas interno de Cajas NAP y Mangas. |
| **Motor Armario/POP** | `frontend/js/pop/v25-nativo-engine.js` (308 KB) | Congelado | Motor nativo de Racks/Armarios OLT/ODF. |
| **Trazabilidad / Lámparas** | `frontend/js/trazabilidad/ftth-luz-global.js` (16 KB) | Activo | Linterna direccional (izquierda/derecha) y potencias ópticas. |
| **Inspectores Flotantes** | `ftth-fibra-inspector.js`, `ftth-splitter-inspector.js`, `ftth-armario-props.js` | 100% Migrados | `FiberInspectorIsland`, `SplitterInspectorIsland`, `ArmarioPropsIsland`. |
| **Islas Modernas** | `ui/src/islands/*.tsx` | Activo | Dashboard, Operaciones, Personalización, Catálogo Tipos, Propiedades, Context Menu, Trace Inspector, Pop Dialogs, Fiber Inspector, Splitter Inspector, Armario Props, Cable Extremos, Type Picker, Project Manager, Layers Tree. |

---

## 2. Contratos Globales Obligatorios

Al envolver un módulo legado en `ui/src/islands-entry.tsx`, **SIEMPRE** preservar sus utilidades públicas:
* `window.FTTHTipos`: conservar `showToast(msg, tipo)` y `getTipos(categoria)`.
* `window.FTTHMapa`: usar `cargarTodosElementos()` tras cualquier `POST`/`PUT`/`DELETE` de elementos; usar `abrirDiagramaDelElemento(id)` para abrir diagramas.
* `window.currentProjectId` y `#project-selector`: leer siempre el proyecto activo dinámicamente antes de abrir cualquier isla (ej. proyecto `sasa` ID 5).

---

## 3. Procedimiento Estándar para Crear o Modernizar una Isla `shadcn/ui`

1. **Auditar primero:** Buscar todas las llamadas al módulo legado (`Select-String` en `frontend/` y `backend/app/api/`).
2. **Aislamiento CSS:** Todo componente vive bajo `.shadcn-island` y portales Radix bajo `#shadcn-portal-root`. Nunca importar `tailwindcss/preflight.css` globalmente.
3. **Componentes modernos (Cero estética Windows XP):**
   * Reemplazar `<select>` nativos por `@radix-ui/react-select` (`@/components/ui/select`).
   * Reemplazar `window.prompt()` / `window.confirm()` por `Dialog` de `shadcn/ui`.
   * Reemplazar menús contextuales crudos (`innerHTML`) por componentes tipados con elevación limpia (`shadow-lg`, `rounded-lg`, iconos `lucide-react`, separadores sutiles).
4. **Compilar y verificar:**
   * `cd ui && npm.cmd run build` $\rightarrow$ genera `ui/dist/islands.js` y `ui/dist/islands.css`.
   * `python -m pytest backend/tests -k "not test_etapa5_ui and not test_flujo_luz_caja_armario"` $\rightarrow$ 607/607 verde.
