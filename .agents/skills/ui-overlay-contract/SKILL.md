---
name: ui-overlay-contract
description: >-
  Contrato de modales, inspectores, linterna de trazabilidad (#torchWin) y capas flotantes:
  escala única de z-index sobre el mapa y el Armario (.pop-modal-v25-native), centrado
  declarativo, aislamiento respecto a la barra lateral (#sidebar-navy) y cero saltos de layout.
---

# Skill: Contrato de Overlays, Z-Index y Ventanas de Trazabilidad

## 1. Escala Única de `z-index` (Obligatoria)

Como el gestor nativo del Armario (`.pop-modal-v25-native`) vive en `document.body` con `z-index: 500000 !important`, **cualquier ventana flotante, menú, toast o linterna de trazabilidad montada en `document.body` que deba verse dentro del Armario TIENE que tener `z-index > 500000`**. Si tiene un valor menor (ej. `255` o `130000`), quedará oculta detrás del Armario y solo se verá al salir al mapa.

| Capa | Selector(es) | `z-index` |
|---|---|---|
| Sidebar / cabecera del mapa | `#sidebar-navy`, `#main-header` | `1000–1050` |
| Diagrama Caja NAP / Manga | `#pop-papel-modal` | `120000` |
| Inspectores abiertos sobre el mapa | `.inspector-root`, `#ftth-splitter-inspector-root` | `130000–150000` |
| Menú contextual del mapa (isla React) | `MapContextMenuIsland` | `255000` |
| **Modal POP / Armario Nativo** | `.pop-modal-v25-native` (`#popModalV25Native`) | **`500000`** |
| Modales dinámicos del POP | `.ov`, `#dynModal`, `#sigModal`, `#editSlotModal`, `#equipmentModal` | **`510000`** |
| Toasts del POP | `.pop-modal-v25-native #toast` | **`520000`** |
| Menús contextuales de línea/puerto del POP | `#lineMenu`, `#cableConnMenu`, `#ozDynNodeMenu` | **`530000`** |
| Leyenda de Comunicación y Hover Trace del POP | `#commLegend`, `#hoverTrace` | **`540000–545000`** |
| Inspectores abiertos sobre el Armario | `body.pop-armario-open .inspector-root`, `FiberInspectorIsland`, `SplitterInspectorIsland` | **`550000`** |
| **Ventana Global de Linterna / Pasar Luz** | `#torchWin`, `#torchWin.torch-win-floating`, `TraceInspectorIsland` | **`560000`** |
| Sub-modales de Inspectores (Historial, Detalle, Editar Puerto, Fotos) | `histRoot`, `detailModal`, sub-modales de `SplitterInspectorIsland`, visor de fotos | **`565000`** |
| Propiedades de Armario | `#ftth-armario-props-root` | **`2000000`** |

> **Regla:** Prohibido usar valores `z-index` fuera de esta tabla. Si un elemento se monta con `document.body.appendChild(...)` y puede activarse desde el Armario, su `z-index` mínimo es `510000`.

---

## 2. Invariante de Visibilidad y Migración a Isla (`TraceInspectorIsland`)

1. **`TraceInspectorIsland` (`frontend/src/islands/TraceInspectorIsland.tsx`):**
   - Es la isla React 19 + `shadcn/ui` que moderniza y desacopla la inyección manual de `#torchWin` y `#commLegend`.
   - Se alimenta del bus interno (`appEvents`: `ftth:luz-actualizada`, `ftth:luz-apagada`, `ftth:comunicacion-actualizada`) y del store `appController` (`openTrace` / `setCommData`). Los eventos internos no se publican en el `window` real.
   - Ubicada en la esquina inferior derecha con `z-index: 560000` flotante, evitando cualquier colisión con `#sidebar-navy` (en el lado izquierdo).
2. **`#torchWin` (Linterna / Pasar Luz - Fallback):**
   - Es transversal (funciona dentro del Armario, dentro de Cajas NAP/Mangas y sobre el Mapa).
   - Debe tener `z-index: 560000 !important` tanto en `frontend/public/css/pop-diagrama.css` como en `frontend/public/css/pop-papel-dinamico.css`.
3. **`#commLegend` (`COMUNICACIÓN · sentido de cada trazabilidad`) y `#hoverTrace`:**
   - Son paneles propios del lienzo del Armario (`z-index: 540000 !important` y `545000 !important`).
   - Al cerrar el Armario (`cerrarArmarioNativo()`), deben ocultarse automáticamente (`.classList.add('hidden')`) para que no queden huérfanos sobre el mapa.
   - Si alguna leyenda inferior izquierda se muestra fuera del Armario, su `left` debe ser $\ge 68\text{ px}$ para no quedar recortada por `#sidebar-navy` (`56px` de ancho).

---

## 3. Centrado Declarativo de Modales

- Overlay: `position: fixed; inset: 0; display: flex; align-items: center; justify-content: center`.
- Ventana: `margin: auto`, sin `top/left/right` iniciales.
- Prohibido centrar con JS después de montar; el arrastre solo fija `left/top` en `mousedown`.
- `.inspector` es exclusivo para drawers laterales derechos; un diálogo centrado usa su propia clase.
