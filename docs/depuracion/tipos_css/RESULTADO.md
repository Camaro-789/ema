# Consolidación CSS — Tipos de Objetos

> **Fecha:** 2026-12-11
> **Alcance:** catálogo de tipos y toast global.

## Qué se retiró

| Archivo | Tamaño |
|---|---:|
| `frontend/css/tipos-pro.css` | 37 KB |

Se mantiene `frontend/js/catalogo/ftth-tipos.js` porque todavía provee helpers
usados por el mapa y los formularios (`showToast`, `getTipos`, presets,
sincronización de splitters/OLT, etc.).

## Cambio importante: `style.css` estaba mezclado

`tipos-pro.css` también contenía los estilos del **toast global**. Antes de
retirarlo se movieron esas reglas a `style.css`.

Al hacerlo se detectó que `style.css` tenía una cola pegada en **UTF-16 LE**
(6,314 bytes) que el navegador no podía aplicar: el archivo mezclaba UTF-8 y
UTF-16. Se dejó `style.css` en UTF-8 limpio, conservando solo la parte que ya
se aplicaba y reinsertando el toast.

Resultado: el toast volvió a funcionar y el archivo quedó sin bytes NUL.

## Verificación

1. Antes: catálogo de tipos abrió en la isla React y toast visible.
2. Se retiró `tipos-pro.css`, se movió el toast y se limpió `style.css`.
3. Después:
   - catálogo de tipos **idéntico** (captura antes/después),
   - toast con posición/colores correctos,
   - smoke de armario, caja, manga, cable y diagrama en verde.

Scripts:

- `backend/tests/e2e/herramientas/verificar_tipos_css.py`
- `backend/tests/e2e/herramientas/smoke_motores.py`
- `backend/tests/unit/test_css_consolidacion.py`

Evidencia:

- `docs/depuracion/tipos_css/antes/01_tipos.png`
- `docs/depuracion/tipos_css/despues/01_tipos.png`
- `docs/depuracion/tipos_css/despues/02_toast.png`
- `docs/depuracion/tipos_css/smoke/`

## Resultado acumulado

```text
CSS inicial: 309,532 bytes
CSS actual:  244,214 bytes
Reducción:   -65,318 bytes (-21.1%)
```

## Qué revisar para validar el impacto

1. **Catálogo de tipos**
   - Abrir Poste, Caja NAP, Manga, Armario, Cable, Ducto, OLT, ODF, Splitter.
   - Crear, editar y eliminar una plantilla.
   - Revisar presets de cable, OLT y ODF.
2. **Toasts globales**
   - Éxito, error e info desde cualquier pantalla.
   - Que aparezcan abajo al centro y por encima de modales.
3. **Mapa**
   - Menú contextual, propiedades de un elemento, colores y etiquetas.
4. **Armario / caja / manga**
   - Abrir los tres motores y hacer una conexión.
5. **Consola del navegador**
   - Sin errores nuevos de CSS/JS.
6. **Gate**
   - `pytest` y `npm run build` en verde.

## Qué queda

- `ftth-tipos.js` sigue vivo: hay que desacoplar sus helpers antes de retirarlo.
- `prop-modal.css`, `pop-diagrama.css`, `pop-papel-dinamico.css` y `style.css`
  requieren refactor por pantalla.

## Correcci�n posterior (regresi�n detectada)

El modal legacy `#ftth-tipos-modal` segu�a en el DOM. Al retirar `tipos-pro.css`
perdi� la regla que lo manten�a oculto y pod�a mostrarse sin estilos al abrir
"Crear Nuevo Tipo". Se corrigi� con una regla expl�cita en `style.css`:

```css
#ftth-tipos-modal,
#tipos-form-section { display: none !important; }
```

La UI activa es la isla `TiposCatalogIsland`, que crea/edita plantillas con
Tailwind. Verificado: abrir cat�logo, abrir "Nuevo Poste" y crear el formulario
sin que aparezca el modal legacy. Capturas en `docs/depuracion/tipos_css/corregido/`.

## Segunda correcci�n: el clic no abr�a nada

Tras ocultar el modal legacy, el bot�n del flyout usaba `onclick="FTTHTipos.abrirTipo(...)"`
y dej� de ser fiable. Se sustituy� por un listener delegado en
`ui/src/islands-entry.tsx` que abre `ShadcnIslands.openTipos(categoria)` al pulsar
`.sub-tipo-btn`. Los 12 `onclick` inline de `frontend/index.html` fueron retirados.

Verificado con clics reales: rail "Tipos de Objetos" -> categor�a Poste -> isla
visible y formulario de creaci�n funcionando. Capturas en `docs/depuracion/tipos_css/delegado/`.
