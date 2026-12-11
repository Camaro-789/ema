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
- **Isla:** React 19 + TypeScript + shadcn/ui en `ui/src/islands/`.

Los scripts legacy se cargan en `frontend/index.html`, pero `ui/src/islands-entry.tsx`
envuelve o reemplaza varios globals (`FTTHFibraInspector`, `FTTHSplitterInspector`,
`FTTHArmarioPropsModal`, `FTTHTipos`, `FTTHPersonalizacion`) con las islas.

---

## 2. Tabla de motores

| Categoría / pantalla | Motor activo | Archivo(s) | Estado | Fallback |
|---|---|---|---|---|
| Colocación y edición en el mapa | Legacy JS | `frontend/js/mapa/ftth-mapa.js` | Activo | — |
| Postes, cajas, mangas, cables, ductos (geometría) | Legacy JS | `ftth-mapa.js` + API | Activo | — |
| Panel de capas y carpetas | Legacy JS | `frontend/js/ftth-carpetas.js` | Activo | — |
| Armario / POP (rack, panel dinámico, matriz) | Motor nativo | `frontend/js/pop/v25-nativo.js` + `v25-nativo-engine.js` | Activo | iframe `pop_gestor_v25.html` con `POP_NATIVO_EN_ARMARIO=0` |
| Propiedades del armario | Isla React | `ui/src/islands/ArmarioPropsIsland.tsx` | Activo | `frontend/js/pop/ftth-armario-props.js` (legacy) |
| Caja NAP / manga (diagrama visual) | Legacy JS | `frontend/js/ftth-pop-papel.js` | Activo, congelado | — |
| Diagrama lógico de caja/armario | Legacy JS | `frontend/js/diagrama/ftth-diagrama.js` | Activo | — |
| Inspector de fibra / cable | Isla React | `ui/src/islands/FiberInspectorIsland.tsx` | Activo | `ftth-fibra-inspector.js` (legacy) |
| Inspector de splitter | Isla React | `ui/src/islands/SplitterInspectorIsland.tsx` | Activo | `ftth-splitter-inspector.js` (legacy) |
| Trazabilidad / linterna | Legacy JS + isla | `frontend/js/trazabilidad/ftth-luz-global.js` + `TraceInspectorIsland.tsx` | Activo | — |
| Menú contextual del mapa | Isla React | `ui/src/islands/MapContextMenuIsland.tsx` | Activo | — |
| Diálogos de POP | Isla React | `ui/src/islands/PopDialogsIsland.tsx` | Activo | — |
| Extremos de cable | Isla React | `ui/src/islands/CableExtremosModalIsland.tsx` | Activo | — |
| Clientes / CRM | Isla React | `ui/src/islands/ClientesIsland.tsx` | Activo | — |
| Dashboard | Isla React | `ui/src/islands/DashboardIsland.tsx` | Activo | modal legacy oculto |
| Proyectos | Isla React | `ui/src/islands/ProjectManagerIsland.tsx` | Activo | selector legacy eliminado |
| Tipos de objetos | Isla React | `ui/src/islands/TiposCatalogIsland.tsx` | Activo | `ftth-tipos.js` (legacy) |
| Personalización | Isla React | `ui/src/islands/PersonalizacionIsland.tsx` | Activo | `ftth-personalizacion.js` (legacy) |
| Login / usuario / roles | Islas React | `AuthIsland`, `AuthUserIsland`, `UserAdminIsland` | Activo | — |

---

## 3. Flags relevantes

En `backend/app/config.py` y `frontend/js/ftth-flags.js`:

| Flag | Valor por defecto | Efecto |
|---|---|---|
| `POP_V25_ENABLED` | `True` | Permite el acceso al diagrama POP heredado |
| `POP_NATIVO_EN_ARMARIO` | `True` | El armario abre con el motor nativo |
| `version_contrato_diagrama` | `1` | Versión del DTO del diagrama |

Con `POP_NATIVO_EN_ARMARIO=0`, `frontend/js/pop/entrada.js` deja pasar la llamada
al motor legacy y `ftth-pop-papel.js` abre el iframe `pop_gestor_v25.html`.

---

## 4. Decisión sobre el fallback iframe del armario

**Decisión: conservarlo temporalmente, desactivado por defecto, y retirarlo en la
Fase F.**

Motivos:

1. El motor nativo está probado: paridad 37/37 contra el v25 y, desde esta fase,
   conexión OLT ↔ splitter **desde la UI** con persistencia verificada
   (`backend/tests/e2e/herramientas/smoke_armario_ui.py`).
2. El iframe vive dentro de `ftth-pop-papel.js`, que sigue siendo el motor de
   **caja y manga**. Retirar solo la rama de armario obliga a tocar un archivo
   congelado sin haber migrado caja/manga.
3. Mantener el fallback detrás de una flag no afecta al usuario (por defecto está
   apagado) y permite comparar si aparece una regresión.
4. La eliminación segura será cuando caja y manga tengan motor nativo y paridad
   probada; ahí se retiran iframe, puente y `pop_gestor_v25.html` juntos.

**Criterio de retiro:** 0 usos del iframe en producción + smoke de armario,
caja, manga y diagrama en verde + comparación visual aprobada.

---

## 5. Deuda visual pendiente (no bloquea Fase A)

- `frontend/index.html` conserva 43 `onclick` y ~2.067 líneas.
- 12 archivos CSS legacy conviven con Tailwind.
- La regla vigente es: **toda UI nueva va a islas**; el host se migra por
  pantalla, no de golpe.
- No se elimina HTML/CSS: se reemplaza la UI escrita a mano por componentes que
  generan ese HTML/CSS desde datos y tokens.
