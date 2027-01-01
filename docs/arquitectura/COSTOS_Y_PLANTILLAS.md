# Catálogo de Insumos, Cotización BOM y Plantillas "Hoja Blanca"

> **Fecha:** 2026-12-31
> **Migración:** `backend/migrations/versions/0026_costos_y_plantillas.py`
> **API:** `backend/app/api/costos.py` (prefijo `/api/costos`, 18 rutas protegidas multi-tenant)

## 1. Modelo multiempresa (9 tablas)

Todas las tablas incluyen `tenant_id` (indexado) y validan acceso usando `tenant_de`, `proyecto_del_tenant` y `elemento_del_tenant`; cualquier acceso cruzado devuelve `404`.

| Tabla | Propósito |
|---|---|
| `empresa_perfil` | Perfil 1:1 por tenant (razón social, RIF/NIT, logo URL/DataURL, color corporativo, pie legal, moneda base). |
| `monedas_tasas` | Tasas de cambio activas/históricas (USD / VES / COP). |
| `insumo_categorias` | Categorías ordenables (Cables, Herrajes, Cajas/Mangas, Equipos, Empalmes, Mano de obra). |
| `insumos` | SKU único por tenant, foto, link de referencia, proveedor, `unidad_base`, `unidad_compra` y `factor_conversion`. |
| `insumo_precios` | Histórico inmutable de precios (`precio_compra`, `precio_base = precio_compra / factor_conversion`, `vigente_desde`, `vigente_hasta`). |
| `reglas_consumo` | Recetas por `objetivo_categoria` o `objetivo_tipo_id` (subtipo), `base_calculo`, `cantidad_por_base`, `merma_pct` y `aplica_estado`. |
| `documento_plantillas` | Plantillas configurables por `tipo_documento` (`cotizacion`, `lista_materiales`, `ficha_caja`, `ficha_manga`, `ficha_armario`, `informe_zona`). |
| `cotizaciones` | Cabecera de cotización versionada con `poligono_geojson`, `tasa_snapshot`, `resumen_poligono_json` y totales congelados. |
| `cotizacion_lineas` | Líneas inmutables con snapshots de SKU, nombre, unidad, cantidad base/final, merma, precio unitario y origen de regla. |

## 2. Cómo agregar insumos y precios

1. Abrir **Catálogo de Insumos y Costos** al final de la barra lateral izquierda (`#btn-catalogo-insumos`).
2. Opcionalmente, en **Monedas y Categorías**, pulsar **Cargar catálogo MVP** (`POST /api/costos/seed-mvp`) para crear categorías (incluida **Mano de obra**), tasas USD/VES/COP, insumos base y reglas MVP (2 flejes lado A + B y 2 herrajes por poste, cable por metro recortado con merma, caja NAP, manga, armario y empalme con MO).
3. En **Insumos**, indicar `unidad_base`, `unidad_compra` y `factor_conversion` (p. ej. `1 carrete = 1000 m`). El sistema calcula y guarda automáticamente `precio_base`.
4. Para actualizar precios, usar el icono de histórico del insumo (`POST /api/costos/insumos/{id}/precios`): cierra la vigencia anterior y crea un registro nuevo sin alterar cotizaciones pasadas.

## 3. Reglas de consumo y prioridad

- **Prioridad:** si existen reglas activas con `objetivo_tipo_id` igual al `tipo_id` de la plantilla del elemento, se aplican **solo esas**; si no, aplican las reglas genéricas (`objetivo_tipo_id = NULL`) de su `objetivo_categoria`.
- `cajanap` y `manga` se evalúan con categorías distintas (no se mezclan).
- Bases soportadas: `por_unidad`, `por_metro_cable`, `por_puerto`, `por_fusion`, `fijo_zona`.

## 4. Cómo cotizar desde el INFORME de Polígono

1. Trazar un área con **Herramientas de red → Informe de área** y abrir **Ver informe de zona**.
2. En el footer del **Informe** (sin alterar las 15 pestañas OZMap), pulsar **Cotizar / Presupuesto** (`data-action="abrir-cotizacion"`).
3. **`POST /api/costos/cotizaciones/calcular`:**
   - **Recorte geométrico de cables con Shapely:** cada `LineString` de cable se intersecta contra el polígono y se suman únicamente los metros Haversine **dentro** del polígono (el informe visual conserva su longitud completa).
   - Aplica merma configurable, conversión de unidades (`factor_conversion`) y conversión de moneda (`tasa_override` opcional).
   - Permite editar cantidades, añadir ítems manuales y elegir alcance (`todo` o `solo_pendientes`).
4. **Guardar versión** persiste un snapshot inmutable (`POST /api/costos/cotizaciones`).
5. **Exportar XLSX** (`GET /api/costos/cotizaciones/{id}/xlsx`) genera un Excel real con `xlsxwriter`, encabezado/logo y fórmulas (`ROUND`, `SUM`).
6. **Imprimir / PDF A4** utiliza la vista React limpia (`DocumentoImprimible` + `@page`/`@media print`), sin `document.write`.

## 5. Plantillas "hoja blanca" y Fichas de campo

- En **Catálogo de Insumos y Costos → Plantillas**, el editor sin código de 2 columnas permite:
  - Crear múltiples plantillas por `tipo_documento` y marcar la predeterminada.
  - Configurar logo, datos fiscales, folio, fecha, bloque de firmas, código QR visual determinista (`<canvas>`) y notas.
  - Activar/desactivar y reordenar bloques (`↑`/`↓`): `resumen_ejecutivo`, `tabla_bom_costos`, `tabla_materiales_tecnico_sin_precios`, `desglose_elementos`, `croquis_mapa_o_diagrama`, `matriz_puertos_fusiones`, `checklist_campo`, `notas_terminos`, `firmas`.
  - Previsualizar en vivo la hoja A4 en la columna derecha.
- **Fichas de campo (Caja, Manga, Armario):** disponibles mediante el botón **Ficha de campo** en `ElementPropertiesIsland` y `ArmarioPropsIsland`. Consultan `GET /api/costos/fichas/{elemento_id}` con cables, splitters/dispositivos, matriz de puertos/fusiones, GPS y checklist interactivo imprimible a A4.
