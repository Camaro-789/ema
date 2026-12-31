# Formas del mapa, cambio de tipo y pulsos de trazado

> **Fecha:** 2026-12-19
> **Alcance:** render de cajas/mangas/postes, renumeración por plantilla dentro
> de una rama, pulso azul doble al trazar cables y z-index del OTDR del armario.

## 1. Formas del mapa

| Elemento | Render actual | Capa |
|---|---|---|
| Caja NAP/CTO y Manga | Círculo nativo MapLibre, radio **8.4** (20 % mayor que 7), color de estado/tipo y borde blanco 2.5 | `ftth-cajas-mangas-layer` + etiqueta `ftth-cajas-mangas-labels-layer` |
| Armario / POP | Conserva su icono SVG actual | `ftth-labels-layer` (`ftth-ico-armario`) |
| Poste / Pole | Cuadrado SDF con esquinas redondeadas (`halfExtent=10`, `corner=3`), `icon-size 0.75`, relleno de color y halo blanco; ~15 px de lado (≈10 % menor que el diámetro de caja 16.8 px) | `ftth-postes-layer` + `ftth-shape-square` en `ftth-iconos.js` |

- Las familias de categorías viven en una sola fuente:
  `FTTHMapa.categorias` (`poste`, `cajaManga`, `otrosNodos`).
  `ftth-carpetas.js` consume esas listas para construir sus filtros, de modo que
  ocultar/mostrar carpetas sigue funcionando con las nuevas capas.
- `CATS_CAJA_MANGA = cajanap, caja, cajas, nap, caja-nap, caja_nap, cto, manga, mangas`.
- `CATS_POSTE = poste, postes, post, pole, poles`.
- El halo de estado (`ftth-estado-halo-layer`) sigue excluyendo los postes.

## 2. Cambio de plantilla/tipo y renumeración

### Reglas

- Cada **plantilla/tipo** tiene su propia secuencia visible (`Poste 8 m #1,
  #2…` es independiente de `Poste 12 m #1, #2…`).
- La secuencia se guarda en `ftth_secuencias` con clave `tipo:<tipo_id>` y se
  reparte de forma atómica (`UPDATE ultimo = ultimo + 1`).
- Al crear un elemento se usa `siguiente_numero_tipo()`.
- Al cambiar `tipo_id` de un elemento:
  1. Se valida que la plantilla exista, sea del mismo proyecto y de la **misma
     rama** (`backend/app/domain/ramas.py`).
  2. El elemento sale de la secuencia del tipo anterior y toma el siguiente
     correlativo de la nueva plantilla.
  3. Si el nombre era el automático `"<Tipo anterior> #<n>"`, se actualiza a
     `"<Tipo nuevo> #<n nuevo>"`; un nombre personalizado se respeta.
  4. El `PUT /api/elementos/{id}` responde también `feature`, `tipo_id` y
     `numero` para que la isla de Propiedades actualice el modal y el mapa sin
     recargar la página.
- Al eliminar una plantilla se borra también su fila de secuencia
  (`eliminar_tipo`), evitando que un id reutilizado en SQLite herede el
  correlativo anterior.
- `GET /api/tipos/{categoria}` devuelve las plantillas de la rama completa
  (p. ej. `poste` incluye alias `pole`), para que el selector de Tipo ofrezca
  solo opciones compatibles.

### UI de propiedades

`frontend/src/islands/ElementPropertiesIsland.tsx`:
- Selector **Plantilla / Tipo** editable.
- Muestra `Número visible: #N` y avisa que al cambiar de plantilla se asigna el
  siguiente número de la nueva.
- Al cambiar la selección actualiza el color por defecto de la nueva plantilla
  y, al guardar, refresca tipo/número/nombre y el mapa.

## 3. Pulso azul doble en el trazado de cables

- Se eliminó el `feature-state: pulsado` que no tenía ninguna expresión de
  pintura asociada (por eso no se veía).
- Se extrajo el motor a **`frontend/js/mapa/ftth-pulsos.js`**
  (`FTTHPulsosMapa.crear({ maxPulsos: 24 })`), reutilizable y con tope de
  pulsos activos: al superar 24 se descarta el más antiguo para evitar que el
  coste por frame crezca sin control.
- Las familias de categorías viven en **`frontend/js/mapa/ftth-categorias.js`**
  (`FTTHCategoriasMapa` en el facade interno), incluido antes de `ftth-mapa.js` en
  el bundle; `LayersIsland` lo consume con `legacy.FTTHCategoriasMapa` y ya no
  duplica listas fallback.
- `ftth-mapa.js` conserva solo los adaptadores de dominio (`_lanzarPulsoEnCoordenada`,
  `_pulsarElemento`, `_detenerPulsosTrazado`) y el contrato global
  `FTTHMapa.categorias` (misma referencia compartida).
- Nuevo motor `_pulsosTrazado` en `ftth-mapa.js`:
  - Fuente `ftth-trazado-pulso-source` + capa `ftth-trazado-pulso-layer`.
  - Cada clic en un poste/nodo trazado agrega un pulso con **dos ondas**
    (segunda desfasada 190 ms), radio 8→32 px, color azul `#0ea5e9`/`#0284c7`.
  - Un único `requestAnimationFrame` + `map.triggerRepaint()` anima todos los
    pulsos activos; varios clics pueden convivir (hasta el tope de 24).
  - `desactivarModoColocacion()` / cancelar / finalizar llaman a
    `_detenerPulsosTrazado()` y ocultan la capa.
  - Independiente del pulso rojo del OTDR.
- **Ruta de fibra en Propiedades:** el clic en un poste del timeline
  (`FiberInspectorIsland`, `[data-route-node-id]`) llama a
  `FTTHMapa.resaltarElemento(id)`, que centra el mapa compensando el ancho real
  del `PanelShell` lateral derecho (`_anchoPanelDerechoMapa`) y lanza
  `_lanzarPulsoEnCoordenada("ruta:<id>", coord, 1500)` sobre el motor azul.
  Se retiró el marcador DOM legado `.ftth-radar-beacon` cuyas clases
  `.radar-wave`/`.radar-core` no tenían CSS (por eso no se veía el pulso).

## 4. OTDR del armario, del diagrama y de Caja/Manga

Los tres localizadores OTDR que antes armaban DOM directo ya salen por el motor
React y usan `ModalShell` (`Z_LAYER.modal = 550000`), por encima del modal
nativo del armario `.pop-modal-v25-native` (`z-index: 500000`):

- **POP / armario:** `engineOtdr.ts` resuelve los cables y llama a
  `openPopOtdr` → isla `PopOtdrModalIsland` (`Select` shadcn).
- **Diagrama lógico:** `diagrama.ts` resuelve los cables y llama a
  `openDiagramaOtdr` → isla `DiagramaOtdrModalIsland` (`Select` shadcn).
- **Caja/Manga:** `panelDerecho.ts` abre el modal de información/OTDR con
  `dialogs.content(...)`; el shell y el foco son de `ModalShell` (`ContentDialog`)
  y el cuerpo sigue siendo el que arma el motor (tablas e inputs propios).

El motor POP, el diagrama y Caja/Manga ignoran `Escape`, `Enter` y `Ctrl+Z`
mientras el foco está dentro de un diálogo React. Ya no existen overrides CSS
por id (`#oz-pop-otdr-dialog`, `#oz-diag-otdr-dialog`, `#oz-v7-info-dialog`).

## 5. Pruebas

- `backend/tests/unit/test_mapa_formas_y_pulsos.py`
- `backend/tests/unit/test_tipos_renumeracion.py`
- `backend/tests/e2e/herramientas/verificar_mapa_tipos_trazado.py`
- Smoke de armario: `smoke_armario_funcional.py`, `smoke_armario_ui.py`,
  `verificar_armario_props.py`.
