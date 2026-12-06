---
name: ftth-fiber-trace-contract
description: Contrato de ingeniería para el trazado de cables de fibra óptica en el mapa (snap canónico a postes/nodos, registro de postes_intermedios y trazado_ruta, anclaje de extremos) y la resolución del recorrido físico y lógico en el Inspector de Fibra (Información y Ruta de fibra). Úsala siempre que modifiques el trazado de cables en ftth-mapa.js, la geometría reactiva en el backend o el inspector ftth-fibra-inspector.js.
---

# Contrato de Trazado y Recorrido de Fibra Óptica (`ftth-fiber-trace-contract`)

Esta skill define las reglas obligatorias para que el trazado de un cable en el mapa, su persistencia en el backend y su visualización en **Propiedades de fibra** (`FTTHFibraInspector`) y en los diagramas (`Armario` / `Caja NAP` / `Manga`) sean **100% consistentes y sin pérdida de nodos**.

---

## 1. Snap Canónico en el Mapa (Cero Desfase por Apilado o Teselas)

En MapLibre (`frontend/js/mapa/ftth-mapa.js`), los objetos anclados a un poste (`cajanap`, `manga`, `reserva`, `luminaria`) sufren un desplazamiento vertical visual en pantalla (`_aplicarDesplazamientoVerticalPostes`, hasta `22 px` al norte según el zoom) y las features devueltas por `queryRenderedFeatures` o `e._layerFeature` tienen coordenadas cuantizadas por la tesela vectorial.

### Regla 1.1 — Coordenada Canónica del Soporte Físico
Cuando el usuario hace clic sobre un elemento durante el trazado de un cable (`handleMapClick`, `finishCableTraceAtPoint`, `handleMapDblClick`, `handleMapContextMenu`):
1. **Separar el nodo lógico del soporte físico de ruta:**
   - `nodoExtremoId` (para anclaje lógico `extremo_A_id` / `extremo_B_id` o `pendientes` de caja): es el `id` del objeto clicado (`cajanap`, `manga`, `armario`, `odf`, `olt`, `poste`).
   - `idRutaNodo` (para `postes_intermedios` y `trazado_ruta`): si el objeto tiene `poste_ref_id` (ej. una `cajanap` montada en un `poste`), su soporte físico de ruta es `Number(feat.properties.poste_ref_id)`; si es un nodo autónomo (`poste`, `armario`, `odf`, `olt`), es `Number(feat.properties.id)`.
2. **Usar siempre la coordenada de `_currentFeatures`:**
   - Para el vértice `[ptLng, ptLat]` de `_pendingLine`, buscar siempre la feature canónica de `idRutaNodo` (o del elemento si no tiene `poste_ref_id`) dentro de `_currentFeatures` (que contiene las coordenadas reales de base de datos sin el offset vertical de `_aplicarDesplazamientoVerticalPostes` ni la cuantización de teselas).

---

## 2. Invariante de Ruta Completa (`postes_intermedios` y `trazado_ruta`)

Un cable trazado de $A \rightarrow P_1 \rightarrow \dots \rightarrow P_n \rightarrow B$ debe guardar en `propiedades_instancia`:
1. **`postes_intermedios`**: Array ordenado de IDs numéricos `[id_origen, id_p1, ..., id_pn, id_destino]` sin duplicados consecutivos.
   - El **primer clic** sobre un poste, armario o contenedor con `poste_ref_id` **debe** invocar `_recordarPoste(idRutaNodo)`.
   - Cada **clic intermedio** sobre un poste o contenedor con `poste_ref_id` **debe** invocar `_recordarPoste(idRutaNodo)`.
   - El **cierre del trazado** (doble clic, clic derecho «Finalizar aquí» o clic derecho en caja/armario) **debe** recuperar el nodo bajo el cursor si existe e invocar `_recordarPoste(idRutaNodo)` y reemplazar el último paso de `_rutaTrazo` por `{ poste: idRutaNodo }`.
2. **`trazado_ruta`**: Receta geométrica viva (`[{ poste: id } | { punto: [lon, lat] }]`) usada por el backend (`backend/app/domain/geometria_cables.py`) para recalcular el `LineString` cuando un poste se mueve.

---

## 3. Resolución Híbrida del Recorrido en `FTTHFibraInspector`

El inspector (`frontend/js/diagrama/ftth-fibra-inspector.js`) nunca debe fallar ni mostrar rutas vacías cuando un cable tiene geometría o `postes_intermedios`:

### Regla 3.1 — Reconciliación de `postes_intermedios` + `trazado_ruta` + Geometría
En `resolverRecorridoFibra(coords, features, postesIntermedios, trazadoRuta)`:
1. **Asociación de objetos montados por `poste_ref_id`:**
   - Además de buscar objetos a $\le \text{TOL\_PUNTO\_M}$ ($2.0\text{ m}$) de cada vértice, todo objeto puntual en `features` cuyo `Number(p.poste_ref_id) === Number(poste.id)` debe incluirse automáticamente en `poste.otros` (para que la Caja NAP o Manga montada en el poste siempre aparezca en el timeline de **Ruta de fibra** aunque tenga offset visual o de coordenadas).
2. **Completitud de Extremos en `postes_trazado`:**
   - Si el primer nodo detectado por geometría (`postes[0]`, en el inicio del cable) o en `trazado_ruta` no está al inicio de `postes_intermedios`, debe incorporarse al inicio de `postes_trazado`.
   - Si el último nodo detectado por geometría (`postes[postes.length - 1]`, al final del cable) o en `trazado_ruta` no está al final de `postes_intermedios`, debe incorporarse al final de `postes_trazado`.
3. **Categoría y Distancias Reales en `postes_trazado`:**
   - Nunca forzar `categoria: 'poste'` en el fallback de `postes_trazado`: usar siempre la categoría real de la feature en inventario (`feat.properties.categoria`, ej. `'armario'`, `'poste'`, `'odf'`, `'olt'`).
   - Si un nodo de `postes_trazado` existe en el inventario pero su coordenada quedó a más de $2.0\text{ m}$ del vértice, calcular su distancia acumulada proyectándolo sobre el vértice más cercano del trazado para no dejar `paso_m: null` ni `acumulada_m: null`.

### Regla 3.2 — Fuente Única entre Pestañas («Información» y «Ruta de fibra»)
En `FTTHFibraInspector.abrir()`:
- Definir una única lista canónica:
  ```javascript
  const listaRuta = (recorrido.postes_trazado && recorrido.postes_trazado.length)
    ? recorrido.postes_trazado
    : (recorrido.postes || []);
  ```
- Tanto el resumen de la pestaña **Información** (`#ffi-postes-ruta`, `#ffi-dist-postes`) como el timeline de la pestaña **Ruta de fibra** (`_poblarRuta`) y la auto-activación de pestaña (`_activarPestana`) deben calcularse a partir de `listaRuta`.

---

## 4. Higiene de Ámbito (Scope Hygiene) en Inspectores

- **Prohibido anidar helpers asíncronos o de UI dentro de utilidades puras:** Funciones como `parseJSON(raw)` o `escapeHtml(v)` deben cerrarse inmediatamente en 4–6 líneas. Nunca insertar helpers de catálogo (`_cargarColoresEnInspector`, `_cargarCatalogoEtiquetas`) dentro del cuerpo de otra función, ya que provoca `ReferenceError` en tiempo de ejecución y aborta silenciosamente la carga del inspector antes de poblar la ruta.
