# Motores activos por categoría

> **Fecha:** 2026-12-10
> **Rama:** `depuracion`
> **Propósito:** dejar claro qué motor renderiza cada pantalla, cuál es el
> fallback y cuándo se puede retirar el código legacy.

---

## 1. Regla de lectura

- **Activo:** lo que el usuario ve hoy.
- **Legacy:** código que sigue cargado pero ya no es la ruta principal.
- **Congelado:** no se reescribe sin smoke test y comparación aprobada.
- **Isla:** React 19 + TypeScript + shadcn/ui en `frontend/src/islands/`.

Los motores legacy de `frontend/js/**` se empaquetan en `/ui-islands/islands.js`
mediante `frontend/vite-legacy-plugin.ts` y se ejecutan con un facade interno de
`window` (`frontend/src/lib/legacy/windowFacade.ts`), no con el `window` real. Las islas
React se montan en un único `AppShell` y consumen `appController`, `currentProject`,
`authSession` y los adaptadores internos de `lib/legacy/**`. En el navegador ya no
existen `window.FTTH*`, `window.ShadcnIslands`, `window.map` ni `window.currentProjectId`.

---

## 2. Tabla de motores

| Categoría / pantalla | Motor activo | Archivo(s) | Estado | Fallback |
|---|---|---|---|---|
| Colocación y edición en el mapa | Legacy JS | `frontend/js/mapa/ftth-mapa.js` | Activo | — |
| Postes, cajas, mangas, cables, ductos (geometría) | Legacy JS | `ftth-mapa.js` + API | Activo | — |
| Panel de capas y carpetas | Isla React | `frontend/src/islands/LayersIsland.tsx` + `frontend/src/lib/layers/layersBridge.ts` | Activo | `#folders-panel` solo como marcador vacío de compatibilidad |
| Buscador de coordenadas / barra superior | Isla React | `frontend/src/islands/CoordinateSearchIsland.tsx` + `frontend/js/app.js` (solo init del mapa) | Activo | Sin buscador OSM/Nominatim ni botones de importar/exportar/quitar capa |
| Selector de vista del mapa | Isla React | `frontend/src/islands/MapBasemapIsland.tsx` | Activo | Única herramienta flotante junto a Capas (Calles/Satélite/Terreno/Híbrido) |
| Armario / POP (rack, panel dinámico, matriz) | Motor nativo | `frontend/js/pop/v25-nativo.js` + `v25-nativo-engine.js` | Activo, única ruta | Sin fallback: el iframe y el puente fueron eliminados |
| Propiedades del armario | Isla React | `frontend/src/islands/ArmarioPropsIsland.tsx` | Activo | `frontend/js/pop/ftth-armario-props.js` (legacy) |
| Caja NAP / manga (diagrama visual) | Legacy JS | `frontend/js/ftth-pop-papel.js` | Activo, congelado | — |
| Diagrama lógico de caja/armario | Legacy JS | `frontend/js/diagrama/ftth-diagrama.js` | Activo | — |
| Inspector de fibra / cable | Isla React | `frontend/src/islands/FiberInspectorIsland.tsx` | Activo | Sin fallback legacy (`ftth-fibra-inspector.js` eliminado; geometría pura en `ftth-fibra-geometria.js`) |
| Inspector de splitter | Isla React | `frontend/src/islands/SplitterInspectorIsland.tsx` | Activo | Sin fallback legacy (`ftth-splitter-inspector.js` eliminado) |
| Trazabilidad / linterna | Legacy JS + isla | `frontend/js/trazabilidad/ftth-luz-global.js` + `TraceInspectorIsland.tsx` | Activo | — |
| Menú contextual del mapa | Isla React | `frontend/src/islands/MapContextMenuIsland.tsx` | Activo | — |
| Diálogos de POP | Isla React | `frontend/src/islands/PopDialogsIsland.tsx` | Activo | — |
| Extremos de cable | Isla React | `frontend/src/islands/CableExtremosModalIsland.tsx` | Activo | — |
| Clientes / CRM | Isla React | `frontend/src/islands/ClientesIsland.tsx` | Activo | — |
| Dashboard | Isla React | `frontend/src/islands/DashboardIsland.tsx` | Activo | modal legacy oculto |
| Proyectos | Isla React | `frontend/src/islands/ProjectManagerIsland.tsx` | Activo | selector legacy eliminado |
| Tipos de objetos | Isla React | `frontend/src/islands/TiposCatalogIsland.tsx` + datos en `frontend/src/lib/catalogo/tipos.ts` | Activo | Sin fallback legacy (`ftth-tipos.js` eliminado) |
| Personalización | Isla React | `frontend/src/islands/PersonalizacionIsland.tsx` | Activo | `ftth-personalizacion.js` (legacy) |
| Login / usuario / roles | Islas React | `AuthIsland`, `AuthUserIsland`, `UserAdminIsland` | Activo | — |

---

| Tipo | Motor activo | Archivos |
|---|---|---|
| Paleta TIA-598, reglas de cable, registro de plantillas visuales | Módulos TS en bundle (sin `window`) | `frontend/src/lib/catalogo/{colores,reglasCable,plantillas}.ts` + `frontend/src/lib/catalogo/plantillas/{fibra,splitter}.ts` |
| Motor de diagrama (consume plantillas TS) | Bundle único | `/ui-islands/islands.js` (`frontend/vite-legacy-plugin.ts` inyecta el registro `lib/catalogo/plantillas.ts` a `ftth-diagrama.js`) |

El antiguo `window.FTTHColores`, `window.FTTHCableReglas`, `window.FTTHPlantillas` y las
plantillas visuales en `frontend/js/` fueron eliminados; ninguna isla ni script crea
globals nuevos de catálogo. Los contratos históricos (`FTTHMapa`, `FTTHPopPapel`,
`FTTHLuzGlobal`, `v25-nativo-engine`, etc.) viven solo en el facade interno del bundle;
los tests `test_arquitectura_sin_puente_catalogo.py` y
`test_arquitectura_sin_puente_global.py` impiden que vuelvan al `window` real o a
`frontend/index.html` como scripts clásicos.

## 3. Flags relevantes

En `backend/app/config.py` y `frontend/js/ftth-flags.js`:

| Flag | Valor por defecto | Efecto |
|---|---|---|
| `POP_V25_ENABLED` | `True` | Permite el acceso al diagrama POP heredado |
| `POP_NATIVO_EN_ARMARIO` | `True` | Redundante: el armario ya solo usa el motor nativo |
| `version_contrato_diagrama` | `1` | Versión del DTO del diagrama |

Histórico: el iframe `pop_gestor_v25.html` y `pop-v25-mapolt-bridge.js` fueron
eliminados en el commit `e892b62`. Además, `ftth-pop-papel.js` redirige
explícitamente el armario al motor nativo (`abrirPopNativo`) antes de tocar el
iframe. Por eso hoy **no hay fallback funcional**: si se fuerza el flag a `0`,
el armario sigue abriendo con el motor nativo.

---

## 4. Decisión sobre el fallback iframe del armario

**Decisión: el fallback ya no existe; el motor nativo es la única ruta.**

Evidencia:

1. `frontend/pop_gestor_v25.html` y `frontend/js/pop-v25-mapolt-bridge.js`
   fueron eliminados en `e892b62`.
2. `frontend/js/ftth-pop-papel.js` (líneas 1519–1527) intercepta `armario` y
   llama a `window.abrirPopNativo(...)`, sin crear iframe.
3. El motor nativo está probado: paridad 37/37 contra el v25 y conexión
   OLT ↔ splitter desde la UI con persistencia verificada
   (`backend/tests/e2e/herramientas/smoke_armario_ui.py`).

**Deuda retirada en Fase F:** las funciones muertas del camino iframe
(`conectarV25`, `inyectarPuente`, `enviarDatosV25`, `recibirMensajeV25`,
`guardarEquipoV25`, etc.) ya se eliminaron de `ftth-pop-papel.js`. El flag
`pop_nativo_en_armario` dejó de consultarse en `entrada.js`: el armario siempre
abre con el motor nativo. Smoke de caja/manga/armario en verde tras la limpieza.

---

## 5. Estado actual de deuda visual

- `frontend/index.html` es un shell mínimo (~81 líneas), sin `onclick` ni
  scripts clásicos: carga MapLibre y el bundle de islas.
- No quedan `innerHTML`, `insertAdjacentHTML`, `outerHTML` ni handlers inline
  `on*` en `frontend/js/` ni `frontend/src/`; las guardias de arquitectura lo exigen.
- Los motores legacy conservan plantillas HTML/SVG como strings que se insertan
  con un parser DOM aislado (`crearFragmentoLegacy` sobre `DOMParser`) y handlers
  por propiedad; la deuda pendiente es migrarlas a DOM/React directo.
- La regla vigente es: **toda UI nueva va a islas**; el host se migra por
  pantalla, no de golpe.
