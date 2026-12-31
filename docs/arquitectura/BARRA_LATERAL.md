# Barra lateral izquierda (rail) unificada

> **Fecha:** 2026-12-19
> **Estado:** el rail usa un único controlador: hover-intent para desplegar
> submenús, clic para fijar/abrir/cerrar, teclado, ARIA y estado activo
> sincronizado con los módulos abiertos.

## 1. Problema anterior

La barra lateral mezclaba tres mecanismos distintos:

| Tipo de acceso | Mecanismo anterior | Síntoma |
|---|---|---|
| Dashboard, Clientes, Reportes | Delegación `data-action` en `ui-acciones.js` | Abrían con clic |
| Operaciones, OLT / ONT | Listeners directos en `frontend/src/islands-entry.tsx` (retirados) | Hoy los abre `LeftRailIsland` vía `appController` |
| Tipos de Objetos, Personalización, Capas | CSS `.oz-rail-item:hover .oz-flyout-panel` | El submenú se abría solo al pasar el cursor; en táctil no era fiable |
| Estado activo | Solo el modal legacy de Tipos marcaba `oz-rail-active` | Los módulos React abiertos no iluminaban el rail |
| Tooltip | `top: 6px` fijo respecto a la barra | Todos los tooltips aparecían arriba, no junto al icono |

Además, los accesos con submenú eran `<div>` sin foco ni teclado, y los flyouts
no cerraban con `Escape` ni con clic fuera.

## 2. Comportamiento único

- **Hover (solo en accesos con submenú):** tras un retardo corto de
  *hover-intent* (`140 ms`) se despliega el flyout; si el cursor entra al panel
  se mantiene abierto y si sale se cierra tras `220 ms`. Pasar el cursor sobre
  un acceso directo nunca abre su módulo, solo su tooltip.
- **Clic en acceso directo** (`Dashboard`, `Clientes`, `Reportes`,
  `Operaciones`, `OLT / ONT`): cierra cualquier despliegue y ejecuta la acción
  que abre su ventana.
- **Clic en acceso con submenú** (`Tipos de Objetos`, `Personalización`,
  `Capas del Proyecto`): si estaba abierto como vista previa por hover, lo
  fija; un segundo clic lo cierra. Si estaba cerrado, lo abre y lo fija. Solo
  puede haber un flyout abierto; abrir otro cierra el anterior.
- **Cerrar flyout:** segundo clic en el mismo acceso, clic fuera del rail,
  `Escape`, salir con el cursor (solo si se abrió por hover) o elegir una opción
  del submenú.
- **Estado activo:** `.active` + `aria-current="page"` en el acceso cuyo módulo
  está abierto (`Dashboard`, `Clientes`, `Reportes`, `Operaciones`, `OLT`,
  `Tipos`, `Personalización`) o cuyo panel está visible (`Capas`). El estilo es
  el mismo para todos; el flyout abierto usa `.open`.
- **Teclado:** `Tab` recorre los botones; `Enter`/`Espacio` activan;
  `ArrowDown`/`ArrowUp`/`Home`/`End` recorren el rail; `ArrowRight` abre el
  flyout y pasa a la primera opción; dentro del flyout las flechas recorren
  opciones y `ArrowLeft`/`Escape` cierran devolviendo el foco al disparador.

## 3. Arquitectura

| Archivo | Responsabilidad |
|---|---|
| `frontend/index.html` | Solo puntos de montaje (`#left-rail-types-mount`, `#herramientas-red-mount`, `#object-dock-mount`, `#coordinate-search-mount`, `#map-basemap-mount`); sin botones ni flyouts escritos a mano. |
| `frontend/src/islands/LeftRailIsland.tsx` | Render React de todos los accesos del rail: directos (Dashboard, Clientes, Reportes, Operaciones, OLT/ONT), Tipos, Personalización y Capas, con sus flyouts y handlers. |
| `frontend/src/islands/HerramientasRedIsland.tsx` / `ObjectDockIsland.tsx` | Resto del rail en islas React (Herramientas de red, Agregar objetos y resumen de colocación). |
| `frontend/src/lib/rail/railController.ts` | Controlador genérico compartido del rail: hover-intent, clic, teclado, ARIA, estado activo y tooltip. |
| `frontend/src/islands-entry.tsx` + `frontend/src/app/AppShell.tsx` | Montan el único árbol React y sus portales; `AppShell` sincroniza `railController.setOpenModules([...])`. |
| `frontend/src/islands/CoordinateSearchIsland.tsx` | Único control de la barra superior: busca coordenadas decimales, centra el mapa y deja marcador. |
| `frontend/src/islands/MapBasemapIsland.tsx` | Selector React de vista del mapa (Calles/Satélite/Terreno/Híbrido) como única herramienta flotante. |
| `frontend/src/islands/LayersIsland.tsx` | Panel derecho completo: carga de carpetas/elementos, orden, drag & drop, plegado y aplicación de filtros al mapa. |
| `frontend/src/lib/layers/layersBridge.ts` | Puente interno de capas: `LayersIsland` registra su API y los motores legacy la consumen vía el facade; sin `window.FTTHCarpetas`. |

El panel de Capas se sincroniza con un `MutationObserver` sobre el marcador vacío
`#folders-panel` (`class`/`style`), de modo que el rail refleja su visibilidad sin
lógica duplicada.

## 4. Cómo añadir un acceso nuevo

1. **Acceso directo:** `<button type="button" class="oz-rail-item no-flyout"
   data-action="miAccion" data-rail="miModulo" aria-label="Mi módulo"
   title="Mi módulo">…<span class="oz-simple-tooltip" aria-hidden="true">Mi
   módulo</span></button>` y registrar `miAccion` en `ui-acciones.js`.
2. **Acceso con submenú:** usar la estructura de `#btn-menu-tipos`
   (`data-rail-flyout`, `.oz-rail-trigger` con `aria-haspopup`,
   `aria-expanded`, `aria-controls`, y `.oz-flyout-panel` con `id`).
3. **Estado activo:** incluir la clave en el arreglo que `AppShell.tsx`
   pasa a `railController.setOpenModules`.
4. **Pruebas:** añadir el acceso a `backend/tests/unit/test_sidebar_navegacion.py`
   y al recorrido de `backend/tests/e2e/herramientas/verificar_sidebar.py`.

## 5. Verificación

- Unitarias: `backend/tests/unit/test_sidebar_navegacion.py`.
- E2E: `backend/tests/e2e/herramientas/verificar_sidebar.py` (estructura ARIA,
  hover-intent que abre el flyout sin abrir módulos, paso del cursor al panel,
  cierre al salir, clic que fija/cierra, un solo flyout, clic fuera, teclado,
  accesos directos, Tipos, Personalización, Capas).
