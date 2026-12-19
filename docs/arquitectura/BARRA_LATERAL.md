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
| Operaciones, OLT / ONT | Listeners directos en `ui/src/islands-entry.tsx` | Abrían con clic, pero por otra vía |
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
| `frontend/index.html` | Markup semántico: accesos directos son `<button class="oz-rail-item no-flyout" data-action data-rail>`; grupos son `<div class="oz-rail-item oz-has-flyout" data-rail-flyout>` con `<button class="oz-rail-trigger">` y panel `id="flyout-*"`. CSS ya no contiene `:hover` para abrir flyouts. |
| `frontend/js/ui-sidebar.js` | Controlador único `window.FTTHSidebar`: abrir/cerrar flyouts, hover-intent con retardos de apertura/cierre y paso del cursor al panel, clic fuera, `Escape`, tooltip posicionado, navegación por teclado, `setOpenModules([...])`, `refresh()`, `openFlyout(key)`, `isFlyoutOpen(key)`. |
| `frontend/js/ui-acciones.js` | Catálogo único de acciones del host (`data-action`), incluido `operaciones`, `olt` y `carpetas`. |
| `ui/src/islands-entry.tsx` | Sincroniza el estado activo llamando a `FTTHSidebar.setOpenModules([...])` con las ventanas React abiertas; ya no registra listeners directos para Operaciones/OLT. |
| `frontend/js/catalogo/ftth-tipos.js` | Compatibilidad legacy: `abrirTipo` cierra el flyout mediante `FTTHSidebar.closeFlyouts()` si el controlador está disponible. |

El panel de Capas se sincroniza con un `MutationObserver` sobre
`#folders-panel` (`class`/`style`), de modo que cualquier isla que lo oculte
actualiza el estado activo sin lógica duplicada.

## 4. Cómo añadir un acceso nuevo

1. **Acceso directo:** `<button type="button" class="oz-rail-item no-flyout"
   data-action="miAccion" data-rail="miModulo" aria-label="Mi módulo"
   title="Mi módulo">…<span class="oz-simple-tooltip" aria-hidden="true">Mi
   módulo</span></button>` y registrar `miAccion` en `ui-acciones.js`.
2. **Acceso con submenú:** usar la estructura de `#btn-menu-tipos`
   (`data-rail-flyout`, `.oz-rail-trigger` con `aria-haspopup`,
   `aria-expanded`, `aria-controls`, y `.oz-flyout-panel` con `id`).
3. **Estado activo:** incluir la clave en el arreglo que `islands-entry.tsx`
   pasa a `setOpenModules`.
4. **Pruebas:** añadir el acceso a `backend/tests/unit/test_sidebar_navegacion.py`
   y al recorrido de `backend/tests/e2e/herramientas/verificar_sidebar.py`.

## 5. Verificación

- Unitarias: `backend/tests/unit/test_sidebar_navegacion.py`.
- E2E: `backend/tests/e2e/herramientas/verificar_sidebar.py` (estructura ARIA,
  hover-intent que abre el flyout sin abrir módulos, paso del cursor al panel,
  cierre al salir, clic que fija/cierra, un solo flyout, clic fuera, teclado,
  accesos directos, Tipos, Personalización, Capas).
- Capturas: `docs/depuracion/sidebar_menu/01_rail_flyout_tipos.jpg` y
  `02_rail_personalizacion.jpg`.
